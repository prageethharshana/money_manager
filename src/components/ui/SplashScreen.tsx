export function SplashScreen() {
  return (
    <div className="flex min-h-dvh items-center justify-center" aria-busy="true" aria-label="Loading">
      <img src="/logo.svg" alt="" className="size-16 animate-pulse rounded-2xl" />
    </div>
  )
}
