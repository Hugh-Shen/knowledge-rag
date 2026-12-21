export function parseRedisConnectionUrl(redisUrl: string) {
  const url = new URL(redisUrl);

  if (url.protocol !== 'redis:' && url.protocol !== 'rediss:') {
    throw new Error(
      'REDIS_URL must use redis:// or rediss:// protocol',
    );
  }

  const dbPath = url.pathname.replace(/^\/+/, '');
  const db = dbPath === '' ? 0 : Number(dbPath);

  if (!Number.isInteger(db) || db < 0) {
    throw new Error('Invalid Redis database index in REDIS_URL');
  }

  const defaultPort = url.protocol === 'rediss:' ? 6380 : 6379;
  const port = url.port === '' ? defaultPort : Number(url.port);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Invalid Redis port in REDIS_URL');
  }

  return {
    host: url.hostname.replace(/^\[|\]$/g, ''),
    port,
    db,

    ...(url.username
      ? { username: decodeURIComponent(url.username) }
      : {}),

    ...(url.password
      ? { password: decodeURIComponent(url.password) }
      : {}),

    ...(url.protocol === 'rediss:' ? { tls: {} } : {}),
  };
}