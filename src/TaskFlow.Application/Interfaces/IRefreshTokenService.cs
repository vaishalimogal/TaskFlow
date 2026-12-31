namespace TaskFlow.Application.Interfaces;

public interface IRefreshTokenService
{
    string GenerateToken();
    string HashToken(string token);
    int GetRefreshTokenLifetimeDays();
}
