declare module "picomatch" {
  export default function picomatch(patterns: string[], options?: { nocase?: boolean }): (path: string) => boolean;
}
