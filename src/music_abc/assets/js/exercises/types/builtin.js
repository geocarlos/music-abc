/** Registers the built-in exercise widgets. The lesson view imports this module once; each exercise task adds its own
 * `registerType` lines here. Registered before the `?mock=1` demo widget, which only fills gaps (`ifMissing`). */
import { registerType } from './index.js';
import { qcType } from './qc.js';
import { listenType } from './listen.js';
import { matchType } from './match.js';
import { orderType } from './order.js';
import { rhythmType } from './rhythm.js'; // task 29
import { buildType } from './build.js'; // task 28
import { earType } from './ear.js'; // task 28

registerType('qc', qcType);
registerType('listen', listenType);
registerType('match', matchType);
registerType('order', orderType);
registerType('rhythm', rhythmType);
registerType('build', buildType);
registerType('ear', earType);
