/** Whether an address is a view of the 3D map: every one that is not a page of its own. The small script in
 *  app/head-scripts.ts asks the same question before any of this has loaded. */
export const showsMap = (pathname: string) =>
  !/^\/(welcome|profile|animalclicks)\/?$/.test(pathname) && !/^\/blog\/./.test(pathname)
