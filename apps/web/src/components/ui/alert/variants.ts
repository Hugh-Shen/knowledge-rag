import { cva } from 'class-variance-authority'

export const alertVariants = cva(
  'relative grid w-full grid-cols-[0_1fr] items-start gap-y-0.5 rounded-lg border px-4 py-3 text-sm has-[>svg]:grid-cols-[calc(var(--spacing)*4)_1fr] has-[>svg]:gap-x-3 [&>svg]:size-4 [&>svg]:translate-y-0.5',
  {
    variants: {
      variant: {
        default: 'bg-card text-card-foreground',
        destructive: 'border-destructive/40 bg-destructive/5 text-destructive',
        warning: 'border-amber-300/60 bg-amber-50 text-amber-800',
        info: 'border-sky-300/60 bg-sky-50 text-sky-800',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)
