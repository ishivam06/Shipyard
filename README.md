# 🚢 Shipyard

<div align="center">

<!-- ![Shipyard Logo](https://placehold.co/200x200/1a1a2e/00d4ff?text=🚢&font=source-code-pro) -->

**A self-hosted, open-source deployment platform**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue.svg)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-18+-green.svg)](https://nodejs.org/)

</div>

---

## 📋 Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Features](#features)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Installation](#installation)
  - [Configuration](#configuration)
- [Frontend](#frontend)
- [Development](#development)
- [Contributing](#contributing)

---

## 🌊 Overview

Shipyard is a multi-server deployment platform that automates the build and deployment of web applications. It follows a microservices architecture with three independent servers that work together to provide a seamless deployment experience.

### How It Works

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│  UploadServer   │────▶│  DeployServer   |───▶│RequestHandler   │
│   (Port 3000)   │     │   (Worker)      │     │  (Port 3001)    │
│                 │     │                 │     │                 │
│ • Accepts repo  │     │ • Downloads     │     │ • Serves built  │
│   URLs          │     │   source        │     │   files from    │
│ • Clones repos  │     │ • Runs build    │     │   S3/R2         │
│ • Uploads to S3 │     │ • Uploads dist  │     │ • Handles       │
│ • Manages queue │     │ • Updates status│     │   caching       │
└─────────────────┘     └─────────────────┘     └─────────────────┘
         │                       │                       │
         ▼                       ▼                       ▼
┌─────────────────────────────────────────────────────────────────┐
│                         Redis Queue                             │
│                    (build-queue, status)                        │
└─────────────────────────────────────────────────────────────────┘
         │                       │                       │
         ▼                       ▼                       ▼
┌─────────────────────────────────────────────────────────────────┐
│                      S3 / Cloudflare R2                         │
│                  (Source & Built Files)                         │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🏗️ Architecture

Shipyard consists of three independent servers:

### 1. UploadServer (`/UploadServer`)

The entry point for deployments. It handles:
- Receiving deployment requests via REST API
- Cloning Git repositories
- Uploading source files to S3/R2
- Managing the build queue
- Tracking deployment status

**Port:** 3000

### 2. DeployServer (`/DeployServer`)

The build worker that processes the queue:
- Downloads source files from S3/R2
- Runs `npm install` and `npm run build`
- Uploads the built `dist/` folder to S3/R2
- Updates deployment status

**Type:** Worker (no HTTP server)

### 3. RequestHandlerServer (`/RequestHandlerServer`)

The CDN-like server that serves built applications:
- Serves static files from S3/R2
- Handles caching with proper headers
- Supports SPA routing (index.html fallback)
- Extracts deployment ID from hostname

**Port:** 3001

---

## ✨ Features

### Security
- 🔒 Input validation on all endpoints
- 🔒 Rate limiting to prevent abuse
- 🔒 Command injection prevention
- 🔒 Path traversal protection
- 🔒 Request size limits

### Performance
- ⚡ Concurrent build processing
- ⚡ Stream-based file uploads
- ⚡ Intelligent caching headers
- ⚡ Batch S3 operations
- ⚡ Automatic cleanup of temp files

### Reliability
- 🛡️ Graceful shutdown handling
- 🛡️ Error recovery and retry logic
- 🛡️ Build timeout protection
- 🛡️ Comprehensive error handling
- 🛡️ Status tracking throughout pipeline

### Developer Experience
- 📝 Health check endpoints
- 📝 Request logging with trace IDs
- 📝 Detailed error messages
- 📝 TypeScript support
- 📝 Environment-based configuration

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** 18+ 
- **Redis** 6+
- **AWS S3** or **Cloudflare R2** bucket
- **Git** (for cloning repositories)

### Installation

#### 1. Clone the repository

```bash
git clone https://github.com/your-org/shipyard.git
cd shipyard
```

#### 2. Install dependencies for each server

```bash
# UploadServer
cd UploadServer
npm install
cp .env.example .env
# Edit .env with your configuration

# DeployServer
cd ../DeployServer
npm install
cp .env.example .env
# Edit .env with your configuration

# RequestHandlerServer
cd ../RequestHandlerServer
npm install
cp .env.example .env
# Edit .env with your configuration
```

#### 3. Build TypeScript (optional)

```bash
npm run build
```

#### 4. Start the servers

```bash
# Terminal 1: UploadServer
cd UploadServer
npm start

# Terminal 2: DeployServer (Worker)
cd DeployServer
npm start

# Terminal 3: RequestHandlerServer
cd RequestHandlerServer
npm start
```

### Configuration

Each server requires environment variables. Copy `.env.example` to `.env` and configure:

## 🖥️ Frontend

Shipyard includes a modern React-based frontend dashboard for managing deployments.

### Features

- **🚀 One-Click Deployments**: Enter a Git repository URL and deploy with a single click
- **📊 Real-time Status Tracking**: Watch your deployment progress through each stage
- **🏥 Health Monitoring**: System health status displayed in the header
- **📜 Deployment History**: View recent deployments with their current status
- **🎨 Modern UI**: Built with React, TypeScript, and Tailwind CSS

### Getting Started with Frontend

```bash
# Navigate to frontend directory
cd Frontend

# Install dependencies
npm install

# Copy environment configuration
cp .env.example .env

# Start development server
npm run dev
```

The frontend will be available at `http://localhost:5173`

### Frontend Structure

```
Frontend/
├── src/
│   ├── components/
│   │   └── DeployForm.tsx    # Main deployment form component
│   ├── services/
│   │   └── api.ts            # API service for UploadServer
│   ├── App.tsx               # Main application component
│   ├── App.css               # Application styles
│   └── main.tsx              # Entry point
├── .env.example              # Environment configuration template
└── package.json
```


---

### RequestHandlerServer

The RequestHandlerServer serves your deployed applications. Access them via subdomain:

```
https://{deployment-id}.yourdomain.com
```

The server extracts the deployment ID from the hostname and serves files from:
```
s3://bucket/dist/{deployment-id}/{path}
```

---

## 🛠️ Development

### Running in Development Mode

```bash
# Each server supports a dev script
npm run dev
```

### Project Structure

```
shipyard/
├── Frontend/                 # React dashboard (NEW!)
│   ├── src/
│   │   ├── components/
│   │   │   └── DeployForm.tsx    # Deployment form component
│   │   ├── services/
│   │   │   └── api.ts            # API integration
│   │   ├── App.tsx               # Main app component
│   │   ├── App.css               # Styles
│   │   └── main.tsx              # Entry point
│   ├── .env.example
│   └── package.json
│
├── UploadServer/
│   ├── src/
│   │   ├── index.ts          # Main server file
│   │   └── util/
│   │       ├── generateId.ts # ID generation utility
│   │       ├── pathUtils.ts  # File path utilities
│   │       └── ulpoadFile.ts # S3 upload utility
│   ├── .env.example
│   └── package.json
│
├── DeployServer/
│   ├── src/
│   │   ├── index.ts          # Main worker file
│   │   ├── aws.ts            # S3 operations
│   │   └── utils.ts          # Build utilities
│   ├── .env.example
│   └── package.json
│
├── RequestHandlerServer/
│   ├── src/
│   │   └── index.ts          # Main server file
│   ├── .env.example
│   └── package.json
│
├── OPTIMIZATIONS.md          # Detailed optimization log
└── README.md                 # This file
```

### Running Tests

```bash
# Tests coming soon
npm test
```

---

## 🤝 Contributing

Contributions are welcome!

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---
<div align="center">

**Shipyard** - Deploy your applications with confidence 🚢

Made with ❤️ by the Shivam

</div>