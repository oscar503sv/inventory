using System.Text;
using System.Threading.RateLimiting;
using Inventory.API.Authentication;
using Inventory.API.Configuration;
using Inventory.API.Health;
using Inventory.API.Middleware;
using Inventory.API.RateLimiting;
using Inventory.Application;
using Inventory.Application.Common.Abstractions;
using Inventory.Infrastructure;
using Inventory.Infrastructure.Security;
using Inventory.Persistence;
using Inventory.Persistence.Seed;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.Net.Http.Headers;
using Microsoft.OpenApi;
using OpenTelemetry.Metrics;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;
using Serilog;
using Serilog.Formatting.Json;
using Shared.Authorization;
using Shared.Authorization.AspNetCore;

Log.Logger = new LoggerConfiguration().WriteTo.Console().CreateBootstrapLogger();

try
{
    var builder = WebApplication.CreateBuilder(args);

    builder.Host.UseSerilog((context, services, configuration) => configuration
        .ReadFrom.Configuration(context.Configuration)
        .ReadFrom.Services(services)
        .Enrich.FromLogContext()
        .WriteTo.Console(new JsonFormatter()));

    var config = builder.Configuration;
    var settings = RuntimeSettings.Load(config, builder.Environment);
    settings.Jwt.ValidateSessionLifetime();

    // --- Application composition (Clean Architecture layers) ---
    builder.Services.AddPersistence(settings.Postgres);
    builder.Services.AddSingleton(settings.Admin);
    builder.Services.AddApplication();
    builder.Services.AddInfrastructure(config);

    // --- HTTP / current user ---
    builder.Services.AddHttpContextAccessor();
    builder.Services.AddScoped<ICurrentUser, CurrentUser>();
    builder.Services.AddControllers();
    builder.Services.AddEndpointsApiExplorer();
    builder.Services.AddProblemDetails(options =>
        options.CustomizeProblemDetails = context => ProblemResponses.Enrich(context.HttpContext, context.ProblemDetails));

    var cors = settings.Cors;
    builder.Services.AddSingleton(cors);
    builder.Services.AddSingleton<RefreshCookie>();
    if (cors.AllowedOrigins.Length > 0)
    {
        builder.Services.AddCors(options => options.AddDefaultPolicy(policy => policy
            .WithOrigins(cors.AllowedOrigins)
            .AllowCredentials()
            .AllowAnyMethod()
            .WithHeaders(HeaderNames.Authorization, HeaderNames.ContentType, RequireRefreshCookieHeaderAttribute.HeaderName,
                CorrelationIdMiddleware.HeaderName)
            .WithExposedHeaders(CorrelationIdMiddleware.HeaderName, HeaderNames.RetryAfter, HeaderNames.Location)));
    }

    // --- AuthN: JWT bearer ---
    var jwt = settings.Jwt;
    builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
        .AddJwtBearer(options =>
        {
            options.Events = new JwtBearerEvents
            {
                OnTokenValidated = async context =>
                {
                    var id = context.Principal?.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
                    var stamp = context.Principal?.FindFirst(JwtTokenGenerator.SecurityStampClaim)?.Value;
                    var db = context.HttpContext.RequestServices.GetRequiredService<IApplicationDbContext>();
                    if (!Guid.TryParse(id, out var userId) || !Guid.TryParse(stamp, out var securityStamp) ||
                        !await db.Users.AnyAsync(u => u.Id == userId && u.IsActive && u.SecurityStamp == securityStamp,
                            context.HttpContext.RequestAborted))
                        context.Fail("Session is no longer valid.");
                }
            };
            options.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidateAudience = true,
                ValidateLifetime = true,
                ValidateIssuerSigningKey = true,
                ValidIssuer = jwt.Issuer,
                ValidAudience = jwt.Audience,
                IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.SigningKey)),
                ClockSkew = TimeSpan.FromSeconds(30)
            };
        });

    // --- AuthZ: permission policies (ADR-003) ---
    builder.Services.AddSingleton<IAuthorizationPolicyProvider, PermissionPolicyProvider>();
    builder.Services.AddScoped<IAuthorizationHandler, PermissionAuthorizationHandler>();
    builder.Services.AddAuthorization(options => options.AddPolicy(Permissions.Warehouses.ReadPolicy, policy => policy
        .RequireAuthenticatedUser()
        .AddRequirements(new PermissionRequirement(Permissions.Warehouses.Read, Permissions.Inventory.Read))));

    var proxySettings = TrustedProxySettings.Load(config);
    builder.Services.Configure<ForwardedHeadersOptions>(options =>
    {
        options.ForwardedHeaders = proxySettings.ForwardedHeaders;
        options.ForwardLimit = proxySettings.ForwardLimit;
        options.KnownProxies.Clear();
        options.KnownIPNetworks.Clear();
        foreach (var proxy in proxySettings.KnownProxies) options.KnownProxies.Add(proxy);
        foreach (var network in proxySettings.KnownIPNetworks) options.KnownIPNetworks.Add(network);
    });
    var authRateSettings = AuthRateLimitSettings.Load(config);
    builder.Services.AddSingleton(authRateSettings);
    builder.Services.AddSingleton<AuthRateLimits>();
    builder.Services.AddScoped<AuthAccountRateLimitFilter>();

    // --- Rate limiting (PRD: Security) ---
    builder.Services.AddRateLimiter(options =>
    {
        options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
        options.OnRejected = (context, _) => new ValueTask(AuthRateLimits.RejectAsync(context.HttpContext, context.Lease));
        options.AddPolicy(AuthRateLimits.PolicyName, context => RateLimitPartition.GetFixedWindowLimiter(
            ClientAddress.PartitionKey(context.Connection.RemoteIpAddress),
            _ => AuthRateLimits.Window(authRateSettings.IpPermitLimit, authRateSettings.WindowSeconds)));
        options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(httpContext =>
            RateLimitPartition.GetFixedWindowLimiter(
                ClientAddress.PartitionKey(httpContext.Connection.RemoteIpAddress),
                _ => new FixedWindowRateLimiterOptions { PermitLimit = 100, Window = TimeSpan.FromMinutes(1) }));
    });

    builder.Services.AddHealthChecks().AddCheck<PostgresReadinessCheck>("postgres",
        tags: ["ready"], timeout: TimeSpan.FromSeconds(3));

    // --- Observability: OpenTelemetry tracing + Prometheus metrics (PRD: Observability) ---
    builder.Services.AddOpenTelemetry()
        .ConfigureResource(resource => resource.AddService("Inventory.API"))
        .WithTracing(tracing => tracing.AddAspNetCoreInstrumentation())
        .WithMetrics(metrics => metrics
            .AddAspNetCoreInstrumentation()
            .AddPrometheusExporter());

    // --- Swagger with JWT support ---
    builder.Services.AddSwaggerGen(options =>
    {
        options.SwaggerDoc("v1", new OpenApiInfo { Title = "Zorqen API", Version = "v1" });
        options.SwaggerDoc("v2", new OpenApiInfo { Title = "Zorqen paged queries", Version = "v2" });
        options.DocInclusionPredicate((document, api) => (api.GroupName ?? "v1") == document);
        options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
        {
            Name = "Authorization",
            Type = SecuritySchemeType.Http,
            Scheme = "bearer",
            BearerFormat = "JWT",
            In = ParameterLocation.Header
        });
        options.AddSecurityRequirement(_ => new OpenApiSecurityRequirement
        {
            [new OpenApiSecuritySchemeReference("Bearer")] = new List<string>()
        });
    });

    var app = builder.Build();

    // --- Pipeline ---
    app.UseForwardedHeaders();
    app.UseMiddleware<CorrelationIdMiddleware>();
    app.UseSerilogRequestLogging();
    app.UseMiddleware<ExceptionHandlingMiddleware>();
    app.UseStatusCodePages(ProblemResponses.WriteStatusAsync);

    if (app.Environment.IsDevelopment())
    {
        app.UseSwagger();
        app.UseSwaggerUI(options =>
        {
            options.SwaggerEndpoint("/swagger/v1/swagger.json", "Zorqen v1");
            options.SwaggerEndpoint("/swagger/v2/swagger.json", "Paged inventory queries v2");
        });
    }

    app.UseRouting();
    if (cors.AllowedOrigins.Length > 0) app.UseCors();
    app.UseRateLimiter();
    app.UseAuthentication();
    app.UseAuthorization();

    app.MapControllers();
    app.MapHealthChecks("/health", new HealthCheckOptions { Predicate = _ => false }).AllowAnonymous();
    app.MapHealthChecks("/ready", new HealthCheckOptions
    {
        Predicate = check => check.Tags.Contains("ready"),
        ResponseWriter = ReadinessResponse.WriteAsync
    }).AllowAnonymous();
    app.MapPrometheusScrapingEndpoint(); // exposes /metrics

    if (settings.InitializeDatabase || args.Contains("--migrate-only"))
        await MigrateAndSeedAsync(app);

    if (!args.Contains("--migrate-only"))
        app.Run();
}
catch (Exception ex)
{
    Log.Fatal(ex, "Inventory API terminated unexpectedly");
    Environment.ExitCode = 1;
}
finally
{
    Log.CloseAndFlush();
}

static async Task MigrateAndSeedAsync(WebApplication app)
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.MigrateAsync();
    await scope.ServiceProvider.GetRequiredService<DatabaseSeeder>().SeedAsync();
    Log.Information("Database migrated and seeded");
}

public partial class Program;
