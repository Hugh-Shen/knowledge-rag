const DATE_TIME_FORMATTER = new Intl.DateTimeFormat('zh-CN', {
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

const RELATIVE_UNITS: ReadonlyArray<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 365 * 24 * 60 * 60 * 1000],
  ['month', 30 * 24 * 60 * 60 * 1000],
  ['day', 24 * 60 * 60 * 1000],
  ['hour', 60 * 60 * 1000],
  ['minute', 60 * 1000],
]

const RELATIVE_FORMATTER = new Intl.RelativeTimeFormat('zh-CN', {
  numeric: 'auto',
})

/**
 * 展示会话最近活动时间：一天内用相对时间，超过一天用具体日期。
 */
export function formatActivityTime(iso: string | null): string {
  if (!iso) {
    return '暂无消息'
  }

  const time = new Date(iso).getTime()

  if (Number.isNaN(time)) {
    return '暂无消息'
  }

  const diff = time - Date.now()

  for (const [unit, unitMs] of RELATIVE_UNITS) {
    if (Math.abs(diff) >= unitMs) {
      return RELATIVE_FORMATTER.format(Math.round(diff / unitMs), unit)
    }
  }

  return '刚刚'
}

/**
 * 展示具体时间点。
 */
export function formatDateTime(iso: string | null): string {
  if (!iso) {
    return '-'
  }

  const date = new Date(iso)

  if (Number.isNaN(date.getTime())) {
    return '-'
  }

  return DATE_TIME_FORMATTER.format(date)
}

/**
 * 展示文件体积。
 */
export function formatFileSize(bytes: number): string {
  if (bytes <= 0) {
    return '0 B'
  }

  const units = ['B', 'KB', 'MB', 'GB']

  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)

  const size = bytes / 1024 ** exponent

  const unit = units[exponent] ?? 'B'

  return `${size >= 10 || exponent === 0 ? Math.round(size) : size.toFixed(1)} ${unit}`
}
