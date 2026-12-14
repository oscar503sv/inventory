using Microsoft.Net.Http.Headers;

namespace Inventory.API.IntegrationTests;

internal static class RefreshCookieHeaders
{
    public static SetCookieHeaderValue Read(HttpResponseMessage response)
    {
        var cookie = SetCookieHeaderValue.Parse(Assert.Single(response.Headers.GetValues("Set-Cookie")));
        Assert.Equal("refreshToken", cookie.Name.Value);
        return cookie;
    }

    public static string Token(HttpResponseMessage response) => Uri.UnescapeDataString(Read(response).Value.Value!);

    public static async Task<HttpResponseMessage> RefreshAsync(HttpClient client, string token)
    {
        using var request = RefreshRequest(token);
        return await client.SendAsync(request);
    }

    public static HttpRequestMessage RefreshRequest(string token)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/refresh");
        request.Headers.Add("Cookie", $"refreshToken={Uri.EscapeDataString(token)}");
        request.Headers.Add("X-Requested-With", "XMLHttpRequest");
        return request;
    }
}
