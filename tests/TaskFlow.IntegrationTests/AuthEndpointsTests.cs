using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using TaskFlow.Application.DTOs.Auth;
using TaskFlow.Application.DTOs.Common;
using TaskFlow.Application.DTOs.Projects;
using TaskFlow.Infrastructure.Data;
using TaskFlow.IntegrationTests.Infrastructure;

namespace TaskFlow.IntegrationTests;

public sealed class AuthEndpointsTests : IClassFixture<TestWebApplicationFactory>
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private readonly TestWebApplicationFactory _factory;

    public AuthEndpointsTests(TestWebApplicationFactory factory)
    {
        _factory = factory;
    }

    [Fact]
    public async Task Register_Login_Refresh_Me_Logout_Flow_Works()
    {
        using var client = _factory.CreateClient();
        var email = $"user-{Guid.NewGuid():N}@example.com";
        const string password = "Password1!";

        var registerResponse = await client.PostAsJsonAsync("/api/v1/auth/register", new
        {
            email,
            password,
            displayName = "Integration User"
        });

        Assert.Equal(HttpStatusCode.Created, registerResponse.StatusCode);
        var registered = await ReadAsync<AuthResponse>(registerResponse);
        Assert.False(string.IsNullOrWhiteSpace(registered.AccessToken));
        Assert.False(string.IsNullOrWhiteSpace(registered.RefreshToken));
        Assert.Equal(email, registered.User.Email);
        Assert.Contains("TeamMember", registered.User.Roles);

        using var loginResponse = await client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            email,
            password
        });

        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);
        var loggedIn = await ReadAsync<AuthResponse>(loginResponse);
        Assert.NotEqual(registered.RefreshToken, loggedIn.RefreshToken);

        using var refreshResponse = await client.PostAsJsonAsync("/api/v1/auth/refresh", new
        {
            refreshToken = loggedIn.RefreshToken
        });

        Assert.Equal(HttpStatusCode.OK, refreshResponse.StatusCode);
        var refreshed = await ReadAsync<AuthResponse>(refreshResponse);
        Assert.NotEqual(loggedIn.RefreshToken, refreshed.RefreshToken);
        Assert.NotEqual(loggedIn.AccessToken, refreshed.AccessToken);

        using var meRequest = new HttpRequestMessage(HttpMethod.Get, "/api/v1/auth/me");
        meRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", refreshed.AccessToken);
        using var meResponse = await client.SendAsync(meRequest);

        Assert.Equal(HttpStatusCode.OK, meResponse.StatusCode);
        var me = await ReadAsync<UserDto>(meResponse);
        Assert.Equal(registered.User.Id, me.Id);
        Assert.Equal(email, me.Email);

        using var logoutRequest = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/logout")
        {
            Content = JsonContent.Create(new { refreshToken = refreshed.RefreshToken })
        };
        logoutRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", refreshed.AccessToken);
        using var logoutResponse = await client.SendAsync(logoutRequest);

        Assert.Equal(HttpStatusCode.NoContent, logoutResponse.StatusCode);

        using var refreshAfterLogout = await client.PostAsJsonAsync("/api/v1/auth/refresh", new
        {
            refreshToken = refreshed.RefreshToken
        });

        Assert.Equal(HttpStatusCode.Unauthorized, refreshAfterLogout.StatusCode);
    }

    [Fact]
    public async Task Register_RejectsDuplicateEmail()
    {
        using var client = _factory.CreateClient();
        var email = $"dupe-{Guid.NewGuid():N}@example.com";
        var payload = new { email, password = "Password1!", displayName = "Dupe User" };

        using var first = await client.PostAsJsonAsync("/api/v1/auth/register", payload);
        using var second = await client.PostAsJsonAsync("/api/v1/auth/register", payload);

        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, second.StatusCode);
    }

    [Fact]
    public async Task Login_RejectsInvalidCredentials()
    {
        using var client = _factory.CreateClient();

        using var response = await client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            email = "missing@example.com",
            password = "Password1!"
        });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task ProtectedProjectsEndpoint_RequiresAuth_AndReturnsDataForAuthenticatedUser()
    {
        using var client = _factory.CreateClient();

        using var unauthorized = await client.GetAsync("/api/v1/projects");
        Assert.Equal(HttpStatusCode.Unauthorized, unauthorized.StatusCode);

        var email = $"projects-{Guid.NewGuid():N}@example.com";
        using var registerResponse = await client.PostAsJsonAsync("/api/v1/auth/register", new
        {
            email,
            password = "Password1!",
            displayName = "Projects User"
        });
        Assert.Equal(HttpStatusCode.Created, registerResponse.StatusCode);
        var auth = await ReadAsync<AuthResponse>(registerResponse);

        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/v1/projects");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);
        using var authorized = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.OK, authorized.StatusCode);
        var payload = await ReadAsync<PagedResult<ProjectListItemDto>>(authorized);
        Assert.NotNull(payload.Items);
        Assert.Equal(0, payload.TotalCount);
    }

    [Fact]
    public async Task Me_RequiresAuthentication()
    {
        using var client = _factory.CreateClient();

        using var response = await client.GetAsync("/api/v1/auth/me");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    private static async Task<T> ReadAsync<T>(HttpResponseMessage response)
    {
        var content = await response.Content.ReadAsStringAsync();
        var value = JsonSerializer.Deserialize<T>(content, JsonOptions);
        Assert.NotNull(value);
        return value;
    }
}
