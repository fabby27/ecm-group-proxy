/**
 * Standalone Proxy Server for ecm-group.org
 * Forwards all requests to starksec-9auh3ge3.manus.space
 * 
 * This is a simplified version optimized for deployment to Render.com
 */

import express from 'express';
import axios from 'axios';

const app = express();
const TARGET_URL = 'https://starksec-9auh3ge3.manus.space';
const PORT = process.env.PORT || 3000;

// Middleware to parse request bodies
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Health check endpoint for Render
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', proxy_target: TARGET_URL });
});

// Proxy handler for all other requests
app.all('*', async (req, res) => {
  try {
    // Build the target URL
    const targetUrl = `${TARGET_URL}${req.path}${req.url.includes('?') ? '?' + req.url.split('?')[1] : ''}`;
    
    console.log(`[Proxy] ${req.method} ${req.path} -> ${targetUrl}`);

    // Forward the request
    const response = await axios({
      method: req.method,
      url: targetUrl,
      headers: {
        ...req.headers,
        host: 'starksec-9auh3ge3.manus.space',
        'x-forwarded-for': req.ip,
        'x-forwarded-proto': req.protocol,
        'x-forwarded-host': req.hostname,
      },
      data: req.body,
      responseType: 'arraybuffer',
      validateStatus: () => true, // Accept any status code
      maxRedirects: 5,
      timeout: 30000,
    });

    // Forward response headers
    Object.entries(response.headers).forEach(([key, value]) => {
      // Skip headers that shouldn't be forwarded
      if (!['transfer-encoding', 'connection', 'keep-alive'].includes(key.toLowerCase())) {
        res.setHeader(key, value);
      }
    });

    // Add custom header to indicate proxied request
    res.setHeader('X-Proxied-By', 'ECM-Proxy');

    // Send the response
    res.status(response.status).send(response.data);
  } catch (error) {
    console.error('[Proxy Error]', error.message);
    
    if (error.code === 'ECONNREFUSED') {
      res.status(502).send('Bad Gateway: Unable to connect to target server');
    } else if (error.code === 'ETIMEDOUT') {
      res.status(504).send('Gateway Timeout: Target server took too long to respond');
    } else {
      res.status(500).send(`Proxy Error: ${error.message}`);
    }
  }
});

// Start the server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ Proxy server running on port ${PORT}`);
  console.log(`📡 Forwarding all requests to: ${TARGET_URL}`);
  console.log(`🏥 Health check available at: http://localhost:${PORT}/health`);
});