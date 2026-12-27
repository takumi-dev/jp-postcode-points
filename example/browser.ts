// For a typed build using the browser-global entry. Classic HTML can instead use a script tag.
import 'jp-postcode-points/browser.js';
const lookup = JpPostcodePoints.createPostalIndex([
  { postcode: '6180000', name: '京都府大山崎町', jis: '26303',
    lat: 34.90277778, lng: 135.6886111, precision: 'municipality' },
]);
const result = lookup('〒６１８－００００');
if (result.status === 'unique') console.log(result.point.name);
