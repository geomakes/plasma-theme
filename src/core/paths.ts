/**
 * Removes trailing "/" characters from a path without a backtracking regular expression: the
 * `\/+$` pattern is super-linear on long slash runs and paths come from the URL.
 */
export function stripTrailingSlashes(path: string): string {
    let end = path.length;
    while (end > 0 && path.charCodeAt(end - 1) === 47) end -= 1;

    return path.slice(0, end);
}
