// Vercel Serverless Function - 增强版API代理
// 支持多个Polymarket API端点

export default async function handler(req, res) {
    // CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    const { endpoint, ...params } = req.query;

    if (!endpoint) {
        return res.status(400).json({ error: 'Missing endpoint' });
    }

    // API端点映射 - 使用最新的Polymarket API
    const endpoints = {
        // Gamma API - 市场数据
        'markets': 'https://gamma-api.polymarket.com/markets',
        'events': 'https://gamma-api.polymarket.com/events',
        
        // CLOB API - 订单簿数据
        'clob-markets': 'https://clob.polymarket.com/markets',
        'clob-prices': 'https://clob.polymarket.com/prices',
        
        // Strapi API - 另一个数据源
        'strapi-markets': 'https://strapi-matic.poly.market/markets',
        
        // Data API - 用户数据
        'positions': 'https://data-api.polymarket.com/positions',
        'activity': 'https://data-api.polymarket.com/activity',
        'trades': 'https://data-api.polymarket.com/trades',
        'earnings': 'https://data-api.polymarket.com/earnings',
        
        // Profile API
        'profile': 'https://polymarket.com/api/profile',
        
        // 直接从Polymarket获取
        'pm-markets': 'https://polymarket.com/api/markets',
    };

    let baseUrl = endpoints[endpoint];
    
    if (!baseUrl) {
        return res.status(400).json({ 
            error: 'Invalid endpoint',
            available: Object.keys(endpoints)
        });
    }

    // 构建URL
    const queryParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== '') {
            queryParams.append(key, value);
        }
    });

    const url = queryParams.toString() ? `${baseUrl}?${queryParams}` : baseUrl;

    try {
        console.log('Fetching:', url);
        
        const response = await fetch(url, {
            method: 'GET',
            headers: {
                'Accept': 'application/json',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Referer': 'https://polymarket.com/',
                'Origin': 'https://polymarket.com'
            },
            timeout: 15000
        });

        const contentType = response.headers.get('content-type');
        
        if (!response.ok) {
            // 尝试备用端点
            if (endpoint === 'markets') {
                console.log('Trying fallback endpoint...');
                const fallbackResponse = await fetch('https://clob.polymarket.com/markets', {
                    headers: {
                        'Accept': 'application/json',
                        'User-Agent': 'Mozilla/5.0'
                    }
                });
                if (fallbackResponse.ok) {
                    const data = await fallbackResponse.json();
                    return res.status(200).json(data);
                }
            }
            
            throw new Error(`API responded with ${response.status}`);
        }

        let data;
        if (contentType && contentType.includes('application/json')) {
            data = await response.json();
        } else {
            const text = await response.text();
            try {
                data = JSON.parse(text);
            } catch {
                data = { raw: text };
            }
        }
        
        res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');
        return res.status(200).json(data);

    } catch (error) {
        console.error('Proxy error:', error.message);
        
        // 返回错误信息，前端会使用备用数据
        return res.status(500).json({ 
            error: 'API fetch failed',
            message: error.message,
            endpoint: endpoint,
            url: url
        });
    }
}
