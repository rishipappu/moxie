// Dev tool: copies the few Material Design Icons (Apache 2.0) the buttons use into src/ui/icons.json.
import * as mdi from '@mdi/js';
import { writeFileSync } from 'node:fs';
const pick = {   chevronDown: 'mdiChevronDown', close: 'mdiClose', plus: 'mdiPlus', minus: 'mdiMinus', check: 'mdiCheck', back: 'mdiArrowLeft', sword: 'mdiSwordCross', fit: 'mdiFitToScreenOutline', swap: 'mdiSwapHorizontal', open: 'mdiOpenInNew', trash: 'mdiTrashCanOutline', more: 'mdiDotsHorizontal', info: 'mdiInformationOutline', sun: 'mdiWhiteBalanceSunny', moon: 'mdiWeatherNight', auto: 'mdiThemeLightDark', games: 'mdiViewGrid', search: 'mdiMagnify', left: 'mdiMenuLeft', right: 'mdiMenuRight', arrow: 'mdiArrowRight', down: 'mdiArrowDown', male: 'mdiGenderMale', female: 'mdiGenderFemale' };
const out = {};
for (const [k, n] of Object.entries(pick)) { if (!mdi[n]) { console.log('missing', k, n); continue; } out[k] = mdi[n]; }
writeFileSync('src/ui/icons.json', JSON.stringify(out, null, 1));
