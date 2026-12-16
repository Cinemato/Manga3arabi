# One image: the API serves the React app from wwwroot and runs background jobs.
# Used by Render (render.yaml).

FROM node:22-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS api
WORKDIR /src
COPY backend/src/Manga3arabi.Api/Manga3arabi.Api.csproj backend/src/Manga3arabi.Api/
RUN dotnet restore backend/src/Manga3arabi.Api/Manga3arabi.Api.csproj
COPY backend/src/Manga3arabi.Api backend/src/Manga3arabi.Api
RUN dotnet publish backend/src/Manga3arabi.Api/Manga3arabi.Api.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=api /app ./
COPY --from=web /web/dist ./wwwroot
ENV ASPNETCORE_ENVIRONMENT=Production
ENV DOTNET_gcServer=0
EXPOSE 8080
CMD ["/bin/sh", "-c", "ASPNETCORE_HTTP_PORTS=${PORT:-8080} exec dotnet Manga3arabi.Api.dll"]
