export const avatarModels = {
 'aria-2': {
  label: 'ARIA 2',
  filename: 'aria2.vrm',
  size: 14905564,
  hash: '0908b1a598473dad4614aa2d66958731960f2fb7e53194dc3f2244aa1da8ef76',
  endpoint: '/avatar/aria-2',
 },
 'sample-b': {
  label: 'AvatarSample B',
  filename: 'AvatarSample_b.vrm',
  size: 17309876,
  hash: 'e1e097a0c0d1d4fe96a7bc9ee772f082263f787054a4bd364d7fd1dea2ea5ac9',
  endpoint: '/avatar/sample-b',
 },
 'pink-aria': {
  label: 'Pink-haired ARIA',
  filename: 'AvatarSample_I.vrm',
  size: 13591812,
  hash: 'bc8ab97bee638d12e5fad255c0fe46e459c772fc416e9479f68c5e0415d84f2a',
  endpoint: '/avatar',
 },
} as const;

export type AvatarId = keyof typeof avatarModels;
export const avatarIds: AvatarId[] = ['aria-2', 'pink-aria', 'sample-b'];
