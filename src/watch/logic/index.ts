/* The pure logic of the watch part: comparing versions, keeping states of a build, the spotlight. */
export * from './diff.js';
export { flagsOf, readResult, type DifftychPair, type DifftychResult } from './result.js';
export * from './signal.js';
export * from './snapshots.js';
export * from './spotlight.js';
