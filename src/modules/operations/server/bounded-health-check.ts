/** Share one read until it settles, even when its deadline has passed. */
export function boundedHealthCheck<Result>(read: () => Promise<Result>, unavailable: () => Result) {
  let pending: Promise<Result> | undefined

  return () => {
    pending ??= new Promise<Result>(resolve => {
      const deadline = setTimeout(() => resolve(unavailable()), 1500)
      deadline.unref()

      const settle = (result: Result) => {
        clearTimeout(deadline)
        pending = undefined
        resolve(result)
      }

      void Promise.resolve().then(read).then(settle, () => settle(unavailable()))
    })
    return pending
  }
}
