/** Goes to another page, also one that isn't ours. In its own file, because tests can't follow. */
export const leave = (url: string) => window.location.assign(url);
/** The same as the browser's own button. */
export const loadAgain = () => window.location.reload();
