# syntax=docker/dockerfile:1

# ---- Stage 1: build the Expo web frontend into static files ----
FROM node:20-slim AS frontend
ENV CI=1 EXPO_NO_TELEMETRY=1
WORKDIR /frontend

# Install deps first for better layer caching.
COPY frontend/package.json ./
RUN npm install

# Build the web bundle -> /frontend/dist, then add favicon + PWA head tags
# and manifest that Expo's metro web export doesn't emit on its own.
COPY frontend/ ./
RUN npx expo export --platform web --output-dir dist && node scripts/postexport-web.js

# ---- Stage 2: Python backend that also serves the built frontend ----
FROM python:3.13-slim AS backend
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app

COPY backend/requirements.txt ./
RUN pip install -r requirements.txt

COPY backend/ ./

# Drop the compiled web app where main.py serves it from (app/static).
COPY --from=frontend /frontend/dist ./app/static

# Railway injects $PORT; default to 8000 for local `docker run`.
ENV PORT=8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
