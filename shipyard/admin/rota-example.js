import {renderRota,validateRota} from './rota.mjs';
import {rotaExample} from './rota-example.mjs';
renderRota(document.getElementById('prototype'),document.getElementById('caveats'),validateRota(rotaExample));
