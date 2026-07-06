const http = require('http');

const data = JSON.stringify({
  tradeDetails: {
    coin: "BTC",
    direction: "LONG",
    entryPrice: 65000,
    stopLoss: 60000,
    stopLossPercentage: 7.69,
    totalCapital: 1000,
    positionSizeUsd: 500,
    actualRiskUsd: 38
  }
});

const req = http.request({
  hostname: 'localhost',
  port: 3000,
  path: '/api/suggest-rescue',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': data.length
  }
}, res => {
  let chunks = '';
  res.on('data', d => chunks += d);
  res.on('end', () => console.log('RESPONSE:', res.statusCode, chunks));
});

req.write(data);
req.end();
