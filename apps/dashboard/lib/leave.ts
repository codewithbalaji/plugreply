/** Goes to another page, also one that isn't ours. In its own file, because tests can't follow. */
export const leave = (url: string) => window.location.assign(url);
