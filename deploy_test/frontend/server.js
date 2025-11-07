const express = require('express');
const app = express();
const PORT = 3000;

// Database connection info (if available)
const dbInfo = process.env.DATABASE_URL 
  ? `Connected to: ${process.env.DATABASE_URL.split('@')[1] || 'database'}` 
  : 'No database configured';

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy',
    service: 'frontend',
    timestamp: new Date().toISOString()
  });
});

// Main page
app.get('/', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Hello World - Railway Test</title>
      <style>
        * {
          margin: 0;
          padding: 0;
          box-sizing: border-box;
        }
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
        }
        .container {
          background: white;
          border-radius: 20px;
          padding: 60px 40px;
          box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
          max-width: 600px;
          width: 100%;
          text-align: center;
        }
        h1 {
          font-size: 3rem;
          color: #333;
          margin-bottom: 20px;
          animation: fadeInDown 0.8s ease;
        }
        .emoji {
          font-size: 4rem;
          margin-bottom: 20px;
          animation: bounce 2s infinite;
        }
        p {
          font-size: 1.2rem;
          color: #666;
          margin-bottom: 15px;
          line-height: 1.6;
        }
        .info {
          background: #f8f9fa;
          border-radius: 10px;
          padding: 20px;
          margin-top: 30px;
          text-align: left;
        }
        .info-item {
          display: flex;
          justify-content: space-between;
          padding: 10px 0;
          border-bottom: 1px solid #e9ecef;
        }
        .info-item:last-child {
          border-bottom: none;
        }
        .label {
          font-weight: 600;
          color: #495057;
        }
        .value {
          color: #6c757d;
          font-family: 'Courier New', monospace;
          font-size: 0.9rem;
        }
        .success {
          color: #28a745;
        }
        @keyframes fadeInDown {
          from {
            opacity: 0;
            transform: translateY(-20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @keyframes bounce {
          0%, 100% {
            transform: translateY(0);
          }
          50% {
            transform: translateY(-20px);
          }
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="emoji">👋</div>
        <h1>Hello World!</h1>
        <p>Your Railway test deployment is working perfectly!</p>
        <p class="success">✓ Frontend service is running</p>
        
        <div class="info">
          <div class="info-item">
            <span class="label">Service:</span>
            <span class="value">Frontend (Node.js + Express)</span>
          </div>
          <div class="info-item">
            <span class="label">Port:</span>
            <span class="value">${PORT}</span>
          </div>
          <div class="info-item">
            <span class="label">Database:</span>
            <span class="value">${dbInfo.slice(0, 10)}...</span>
          </div>
          <div class="info-item">
            <span class="label">Timestamp:</span>
            <span class="value">${new Date().toISOString()}</span>
          </div>
        </div>
      </div>
    </body>
    </html>
  `);
});

// API endpoint
app.get('/api/info', (req, res) => {
  res.json({
    service: 'hello-world-frontend',
    version: '1.0.0',
    environment: process.env.NODE_ENV || 'development',
    port: PORT,
    database: dbInfo,
    timestamp: new Date().toISOString()
  });
});

const server = app.listen(PORT, '::', () => {
  console.log(`✓ Frontend server running on port ${PORT}`);
  console.log(`✓ Database URL: ${process.env.DATABASE_URL}`);
  console.log(`✓ Service name: ${process.env.RAILWAY_SERVICE_NAME}`);
  console.log(`✓ Health check: http://localhost:${PORT}/health`);
  console.log(`✓ API info: http://localhost:${PORT}/api/info`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  server.close(() => {
    console.log('HTTP server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT signal received: closing HTTP server');
  server.close(() => {
    console.log('HTTP server closed');
    process.exit(0);
  });
});

