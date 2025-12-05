const axios = require('axios');
const LoginLocation = require('../models/LoginLocation');

// Known VPN/Datacenter IP ranges (sample - in production use a comprehensive database)
const knownVpnRanges = [
    '104.238.', '45.33.', '45.56.', '45.79.', '50.116.', // Linode
    '159.89.', '167.99.', '178.62.', '188.166.', '206.189.', // DigitalOcean
    '35.', '34.', '104.196.', // Google Cloud
    '52.', '54.', '18.', // AWS
    '13.', '40.', '104.40.', // Azure
    '198.211.', '209.97.', '68.183.', // DigitalOcean
    '95.179.', '45.32.', '45.63.', '45.76.', '45.77.', '66.42.', '78.141.', '108.61.', '136.244.', '144.202.', '149.28.', '155.138.', '207.148.', '208.167.', // Vultr
    '46.101.', '46.166.', '62.210.', '80.240.', '83.136.', // Various VPN providers
];

// Known Tor exit nodes (sample)
const knownTorExitNodes = new Set([
    // This would be populated with actual Tor exit node IPs
    // In production, use a Tor exit node list service
]);

// Parse user agent to get device info
function parseUserAgent(userAgent) {
    const ua = userAgent || '';
    
    let browser = 'Unknown';
    let os = 'Unknown';
    let device = 'Desktop';
    let isMobile = false;

    // Browser detection
    if (ua.includes('Firefox')) browser = 'Firefox';
    else if (ua.includes('Chrome')) browser = 'Chrome';
    else if (ua.includes('Safari')) browser = 'Safari';
    else if (ua.includes('Edge')) browser = 'Edge';
    else if (ua.includes('Opera')) browser = 'Opera';
    else if (ua.includes('MSIE') || ua.includes('Trident')) browser = 'Internet Explorer';

    // OS detection
    if (ua.includes('Windows')) os = 'Windows';
    else if (ua.includes('Mac OS')) os = 'macOS';
    else if (ua.includes('Linux')) os = 'Linux';
    else if (ua.includes('Android')) os = 'Android';
    else if (ua.includes('iOS') || ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';

    // Mobile detection
    if (ua.includes('Mobile') || ua.includes('Android') || ua.includes('iPhone')) {
        isMobile = true;
        device = 'Mobile';
    }
    if (ua.includes('Tablet') || ua.includes('iPad')) {
        device = 'Tablet';
    }

    return { browser, os, device, isMobile, userAgent: ua };
}

// Check if IP is in known VPN ranges
function isKnownVpnIp(ip) {
    return knownVpnRanges.some(range => ip.startsWith(range));
}

// Check if IP is a Tor exit node
function isTorExitNode(ip) {
    return knownTorExitNodes.has(ip);
}

// Get geolocation and VPN detection from free API
async function getIpInfo(ip) {
    try {
        // Use ip-api.com (free, 45 requests/minute)
        const response = await axios.get(`http://ip-api.com/json/${ip}?fields=status,message,country,countryCode,region,regionName,city,lat,lon,timezone,isp,org,as,proxy,hosting`, {
            timeout: 5000
        });

        if (response.data.status === 'success') {
            return {
                success: true,
                location: {
                    country: response.data.country,
                    countryCode: response.data.countryCode,
                    region: response.data.regionName,
                    city: response.data.city,
                    latitude: response.data.lat,
                    longitude: response.data.lon,
                    timezone: response.data.timezone,
                    isp: response.data.isp,
                    org: response.data.org
                },
                security: {
                    isProxy: response.data.proxy || false,
                    isDatacenter: response.data.hosting || false
                }
            };
        }
        
        return { success: false, error: response.data.message };
    } catch (error) {
        console.error('IP lookup error:', error.message);
        return { success: false, error: error.message };
    }
}

// Additional VPN detection using vpnapi.io (optional - requires API key)
async function checkVpnApi(ip, apiKey) {
    if (!apiKey) return null;
    
    try {
        const response = await axios.get(`https://vpnapi.io/api/${ip}?key=${apiKey}`, {
            timeout: 5000
        });
        
        return {
            isVpn: response.data.security?.vpn || false,
            isProxy: response.data.security?.proxy || false,
            isTor: response.data.security?.tor || false,
            isRelay: response.data.security?.relay || false
        };
    } catch (error) {
        console.error('VPN API error:', error.message);
        return null;
    }
}

// Main VPN detection middleware
const vpnDetection = async (req, res, next) => {
    try {
        // Get real IP (considering proxies/load balancers)
        const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
                   req.headers['x-real-ip'] ||
                   req.connection?.remoteAddress ||
                   req.socket?.remoteAddress ||
                   req.ip ||
                   '127.0.0.1';

        // Clean IPv6 localhost
        const cleanIp = ip === '::1' ? '127.0.0.1' : ip.replace('::ffff:', '');

        // Initialize security info
        let securityInfo = {
            isVpn: false,
            isProxy: false,
            isTor: false,
            isDatacenter: false,
            threatLevel: 'low',
            blocked: false,
            blockReason: null
        };

        let locationInfo = {
            country: 'Unknown',
            countryCode: 'XX',
            region: '',
            city: '',
            latitude: 0,
            longitude: 0,
            timezone: '',
            isp: '',
            org: ''
        };

        // Skip VPN check for localhost
        if (cleanIp === '127.0.0.1' || cleanIp === 'localhost') {
            locationInfo = {
                country: 'Local',
                countryCode: 'LO',
                region: 'Development',
                city: 'Localhost',
                latitude: 0,
                longitude: 0,
                timezone: 'UTC',
                isp: 'Local Development',
                org: 'Development'
            };
        } else {
            // Check if IP was previously blocked
            const ipBlockStatus = await LoginLocation.isIpBlocked(cleanIp);
            if (ipBlockStatus.blocked) {
                securityInfo.blocked = true;
                securityInfo.blockReason = ipBlockStatus.reason;
            }

            // Check known VPN ranges
            if (isKnownVpnIp(cleanIp)) {
                securityInfo.isVpn = true;
                securityInfo.threatLevel = 'medium';
            }

            // Check Tor exit nodes
            if (isTorExitNode(cleanIp)) {
                securityInfo.isTor = true;
                securityInfo.threatLevel = 'high';
            }

            // Get IP geolocation info
            const ipInfo = await getIpInfo(cleanIp);
            if (ipInfo.success) {
                locationInfo = ipInfo.location;
                
                if (ipInfo.security.isProxy) {
                    securityInfo.isProxy = true;
                    securityInfo.threatLevel = securityInfo.threatLevel === 'low' ? 'medium' : securityInfo.threatLevel;
                }
                
                if (ipInfo.security.isDatacenter) {
                    securityInfo.isDatacenter = true;
                    securityInfo.threatLevel = 'medium';
                }
            }

            // Optional: Check with VPN API service
            const vpnApiKey = process.env.VPN_API_KEY;
            if (vpnApiKey) {
                const vpnCheck = await checkVpnApi(cleanIp, vpnApiKey);
                if (vpnCheck) {
                    if (vpnCheck.isVpn) securityInfo.isVpn = true;
                    if (vpnCheck.isProxy) securityInfo.isProxy = true;
                    if (vpnCheck.isTor) {
                        securityInfo.isTor = true;
                        securityInfo.threatLevel = 'high';
                    }
                }
            }

            // Determine final threat level
            if (securityInfo.isVpn || securityInfo.isProxy) {
                securityInfo.threatLevel = 'medium';
            }
            if (securityInfo.isTor) {
                securityInfo.threatLevel = 'high';
            }
        }

        // Parse device info
        const deviceInfo = parseUserAgent(req.headers['user-agent']);

        // Attach to request object
        req.ipInfo = {
            ip: cleanIp,
            location: locationInfo,
            security: securityInfo,
            device: deviceInfo
        };

        next();
    } catch (error) {
        console.error('VPN detection error:', error);
        // Continue even if detection fails
        req.ipInfo = {
            ip: req.ip || '0.0.0.0',
            location: { country: 'Unknown', countryCode: 'XX' },
            security: { isVpn: false, isProxy: false, isTor: false, threatLevel: 'low', blocked: false },
            device: parseUserAgent(req.headers['user-agent'])
        };
        next();
    }
};

// Middleware to block VPN connections (use on specific routes)
const blockVpn = (options = {}) => {
    const { 
        blockVpn = true, 
        blockProxy = true, 
        blockTor = true, 
        blockDatacenter = false,
        allowedCountries = null,
        blockedCountries = null
    } = options;

    return (req, res, next) => {
        const { security, location } = req.ipInfo || {};

        if (!security) {
            return next();
        }

        // Check if already blocked
        if (security.blocked) {
            return res.status(403).json({
                success: false,
                message: 'Access denied: Your IP has been blocked',
                reason: security.blockReason || 'Security violation'
            });
        }

        // Block VPN
        if (blockVpn && security.isVpn) {
            return res.status(403).json({
                success: false,
                message: 'Access denied: VPN connections are not allowed',
                code: 'VPN_BLOCKED'
            });
        }

        // Block Proxy
        if (blockProxy && security.isProxy) {
            return res.status(403).json({
                success: false,
                message: 'Access denied: Proxy connections are not allowed',
                code: 'PROXY_BLOCKED'
            });
        }

        // Block Tor
        if (blockTor && security.isTor) {
            return res.status(403).json({
                success: false,
                message: 'Access denied: Tor connections are not allowed',
                code: 'TOR_BLOCKED'
            });
        }

        // Block Datacenter IPs
        if (blockDatacenter && security.isDatacenter) {
            return res.status(403).json({
                success: false,
                message: 'Access denied: Datacenter IPs are not allowed',
                code: 'DATACENTER_BLOCKED'
            });
        }

        // Country restrictions
        if (allowedCountries && !allowedCountries.includes(location?.countryCode)) {
            return res.status(403).json({
                success: false,
                message: 'Access denied: Your country is not allowed',
                code: 'COUNTRY_BLOCKED'
            });
        }

        if (blockedCountries && blockedCountries.includes(location?.countryCode)) {
            return res.status(403).json({
                success: false,
                message: 'Access denied: Your country is blocked',
                code: 'COUNTRY_BLOCKED'
            });
        }

        next();
    };
};

// Log login attempt
const logLoginAttempt = async (userId, ipInfo, status, failReason = null) => {
    try {
        const loginLog = new LoginLocation({
            user: userId,
            ip: ipInfo.ip,
            location: ipInfo.location,
            security: ipInfo.security,
            device: ipInfo.device,
            status: status,
            failReason: failReason,
            sessionId: require('crypto').randomBytes(16).toString('hex'),
            isActive: status === 'success'
        });

        await loginLog.save();
        return loginLog;
    } catch (error) {
        console.error('Error logging login attempt:', error);
        return null;
    }
};

// End user session
const endSession = async (userId, sessionId) => {
    try {
        await LoginLocation.updateOne(
            { user: userId, sessionId: sessionId, isActive: true },
            { isActive: false, logoutAt: new Date() }
        );
    } catch (error) {
        console.error('Error ending session:', error);
    }
};

module.exports = {
    vpnDetection,
    blockVpn,
    logLoginAttempt,
    endSession,
    parseUserAgent,
    getIpInfo
};
