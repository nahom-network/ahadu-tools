export function escapeWifiValue(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1');
}

export function buildWifiPayload(options: {
  ssid: string;
  password: string;
  security: 'WPA' | 'WEP' | 'nopass';
  hidden: boolean;
}): string {
  const type = options.security === 'nopass' ? 'nopass' : options.security;
  const parts = [`WIFI:T:${type}`, `S:${escapeWifiValue(options.ssid)}`];
  if (options.security !== 'nopass') parts.push(`P:${escapeWifiValue(options.password)}`);
  if (options.hidden) parts.push('H:true');
  return `${parts.join(';')};;`;
}
