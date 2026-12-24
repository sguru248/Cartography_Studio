/**
 * Pointers to styles and layers that Esri and John Nelson publish on ArcGIS Online.
 * Only ids, titles and credits live here. The content itself stays on Esri's servers and loads when someone opens it.
 */
export type Licence = 'esri' | 'open' | 'none';
export interface StyleSet { id: string; title: string; kind: 'web' | 'stylx'; author: string; licence: Licence; note?: string; mb?: number;
  /** What the style holds when none of it can be used on a web map. */
  proOnly?: string }
export const LICENCE: Record<Licence, { name: string; text: string }> = {
  esri: { name: 'Esri terms', text: 'Published under the Esri Master License Agreement. Use it with Esri software and credit Esri.' },
  open: { name: 'Free to use', text: 'The author invites people to use it. A link back is kind.' },
  none: { name: 'No licence stated', text: 'Shared publicly without licence wording. Treat it as Esri content and check before you publish or sell work made with it.' },
};
const E = 'Esri', N = 'John Nelson'; const web = (id: string, title: string): StyleSet => ({ id, title, kind: 'web', author: E, licence: 'none' }); const nelson = (id: string, title: string, mb: number, licence: Licence = 'esri', proOnly?: string): StyleSet => ({ id, title, kind: 'stylx', author: N, licence, mb, proOnly });
const pro = (id: string, title: string, licence: Licence = 'none', author = E): StyleSet => ({ id, title, kind: 'stylx', author, licence });

export const NELSON: StyleSet[] = [
  nelson('93a6d9ea3b54478193ba566ab9d8b748', 'Firefly', 0.4), nelson('936edb7f57334763a8247d1019a9de51', 'Watercolor', 27.4), nelson('236a170ca687438d83fef046297d243f', 'Pen and Ink', 0.3), nelson('365ce8ecdaa242ce9aabcd1668f8f660', 'Sketch', 1.2),
  nelson('87abe491604e45629e562903450947b7', 'Hachure', 1.5), nelson('1f25b31793cd4e7391b0cd51b9b79783', 'Imhof', 0.1), nelson('6c01b3d015ce40eca7846941d6313fe8', 'Paper Cut', 2.7), nelson('16d986275e62408fa1027dee5b257028', 'Cross Stitch', 1.2),
  nelson('f25e23a34ba245c98a3791e0a661f19b', 'Felt', 22.6), nelson('2a9fc732c5d24fe3865d2c04ff72d8cd', 'Plastic Brick', 17.1), nelson('58e11ce83ae64dcf87b084dd3b9bbcd2', 'Pirate Map', 2.1), nelson('0ca1526cfa254f4e9d4b1392b343861d', 'My Precious', 13),
  nelson('1087c5bde93240b3aeb07da09665bd02', 'One Style to Rule Them All', 0.2), nelson('191ef05f8bd844c68eee365ada32561b', 'George Washington', 1.5), nelson('7e397116b3404b48bd29e46e9e87efd7', 'New Amsterdam', 1.6), nelson('84ac88d559664351a4652714ea40cd71', 'Water World', 0.4),
  nelson('82b454b4651643d3aa0fca3caf4945f7', 'Physical Geography Atlas', 1.9, 'open'), nelson('8139c05b1ff84ad08f63d1bc672dab38', 'Annapolis', 2, 'open'), nelson('a31778afb8ce43e4994a37e0c64a419b', 'Hatched Fills', 0.1, 'open'), nelson('e9c4f4cd7c1d4bac884091689b2985d1', 'Overlay Fade', 0.1, 'open'),
  nelson('3cbb43627b5a47438b8882a5d5a0c662', 'Ice Mountain', 0.1, 'esri', 'north arrows and colour schemes'), nelson('1c89a909a5cb4efa8fc9df85a86b06f2', 'Glassy Orb', 0.1), nelson('62945cc74c7e4eb7b4e3141783f1db09', 'Line Texture', 0.1, 'none'), nelson('53e8b1b160e24343a67f5f486ae3d32c', 'River Map', 0.2, 'none'),
  nelson('d11ceb4b0fb14c7b8e7ee3391f8199a9', "I'm Sorry Dave", 0.1, 'none'), nelson('bf83356620d94314b50616612a9a5a22', 'Earth Peel', 13.6, 'none'), nelson('9dedb62208ed435b83edb799baa5f457', 'Checkered Backgrounds', 0.1), nelson('998442e7b1e943e592b67ec03091fcbe', 'Glassy North Arrows', 0.1, 'esri', 'north arrows'),
  nelson('ff2595989f164776ac6d3794948b9379', 'Beer Colours', 0.1, 'none', 'colours and colour schemes'), nelson('5189d6227cae42de89c1cdfaee396792', 'Illuminated Labels', 0.1), nelson('a17add8e794c447281bae8ca905f9f14', 'Branded Text', 0.7, 'none'), nelson('50e61e4c8ee442c6b4d83ca54897a2d5', 'WPA Poster', 188.4),
];
export const ESRI_WEB: StyleSet[] = [
  web('f8a881fdaff34c788c43583144c6f09a', 'Firefly'), web('432547a86bcb45b48c8aaa2fb0d52454', 'Polygon Fill'), web('807adef8568448318173798e15954ee5', 'Hatch Fill'), web('c4d80992510449289edc5cc0db28d5c0', 'Pencil Landscape'), web('e6ad877235bc41a395a17bed100cf2f4', 'Land Use and Land Cover'),
  web('3d19fb00b1e8460fb4c699e77a2930e3', 'Lines'), web('952c4f51ba8f4a559b27715faf096f5d', 'Dashed Line'), web('971bd7dfb0684860957ab7844a245bc1', 'Transportation'), web('eef578633a3e41b985d0c980275c6d74', 'Arrows'), web('a63b3a4631ae41d4a1bc3ba6d9c85bfe', 'Shapes'), web('70ccf6bcbd304773a164be896e76edd3', 'Pins'), web('9a13182126fd4a52ae75f7112717dd8e', 'Numeric'),
  web('0754a52500c546e2970e225bd087ef27', 'Symbol Pairs'), web('738c8d0e43464829bc816185f11eb954', 'Points of Interest'), web('36359a4a8f3143b6bf44d5688e007900', 'National Park Service'), web('6eeef46c653b40c9bda04f9bed913b70', 'Government'), web('b117b6e14d7b429a9ea8c58a5cb6abad', 'Public Safety'), web('596575080d834233889a2a7ae2f13e40', 'Calcite Symbols'), web('e735e01bd1d34c2eaaafa3229c231be2', 'Animated (shown still)'),
  web('e08037675f354ea1bab42359b9a0c04b', 'Trees'), web('45ffe981ef1c4b82933f227c17c5ff80', 'Landforms'), web('bedfab602abc49e0800482182f0c3e19', 'Natural Landscape 1'), web('f2aaebea3bf04c65ba97f7f5c020ce3b', 'Natural Landscape 2'), web('e9cb6bb3273342b69628e0da4be1b60c', 'Human Landscape 1'), web('8560ce55ee7547a0b6b1d59df76d3f6b', 'Human Landscape 2'), web('fe12ab0e0c834ca2adff4e10f68e1327', 'Buildings'), web('0d9f00ffc3af4d128ac5771e3dbce440', 'Vehicles'), web('1fbb242c54e4415d9b8e8a343ca7a9d0', 'Animals'),
];
export const ESRI_PRO: StyleSet[] = [
  pro('96f711a17b824752b2521699c0722933', 'Geology 24K'), pro('af9f8890a08547dda5da6da459c36a05', 'Transportation'), pro('bc0f7fd9086f4733ba2e2e1beacc3b9c', 'Forestry'), pro('a4ba549116694dc7833ddd0d50c64601', 'Conservation'), pro('e388fff3de78412a8fc8cfe0fa04e767', 'Environmental'), pro('d4af79f7e7134c2d8289fdaf78d895c3', 'Weather'), pro('e7dbaf6be15749f0b901346db8692008', 'Meteorological'),
  pro('c19eacd596794591a0fd8dd7aed38978', 'Utilities'), pro('ad412c2ee6ea4be49655df4442de5994', 'Water Wastewater'), pro('3b9f85ff41db4901a93e0af0a4e07bac', 'Civic'), pro('8045347d64eb461a801d5bb3b7413b5b', 'Public Signs'), { ...pro('cbde88ba7e5a4288a74b4f05bb619f5e', 'Mining'), proOnly: 'font symbols' }, pro('7a27a6fe1c0340a5aa05fe18c01326db', 'Oil and Gas'), pro('18d4ce52ac70497b818bf6f29ea7be64', 'Wildfire'),
  pro('db3a871073bf48b4ba5f6dd54819c69f', 'US Highway Shields'), pro('094318a496564c22bd912d81e2e814b2', 'Crime Analysis'), pro('790acc3fda43456d9d6daf002ab01e41', 'Real Estate'), pro('ce99afc30e284ecc903c50f4fbf32425', 'Ordnance Survey'), pro('1a1f8b3708484552b4ee8ac67d010b0b', 'Caves'), pro('4a7cff2b1a8d40f6af26388dee090226', 'ESRI (classic)'), pro('35b9abb28d1444d2bd0665fc1bb8df2e', 'Wavy Hatch Fill', 'open', 'Esri UK'),
];
export const SETS = [...NELSON, ...ESRI_WEB, ...ESRI_PRO];
export const setById = (id: string) => SETS.find(s => s.id === id);

/** Ready-to-use layers, hand-picked for size and shape. */
export const ATLAS: { id: string; title: string; note: string }[] = [
  { id: '2b93b06dc0dc4e809d3c8db5cb96ba69', title: 'World countries', note: 'Generalised boundaries' }, { id: '6996f03a1b364dbab4008d99380370ed', title: 'World cities', note: 'With population rank' }, { id: '9e2f2b544c954fda9cd13b7f3e6eebce', title: 'Recent earthquakes', note: 'Live, from USGS' },
  { id: '248e7b5827a34b248647afb012c58787', title: 'Active hurricanes', note: 'Live tracks and forecasts' }, { id: '8c2d6d7df8fa4142b0a1211c8dd66903', title: 'US states', note: 'Generalised boundaries' }, { id: '3c164274a80748dda926a046525da610', title: 'US counties', note: 'Generalised boundaries' }, { id: '9df5e769bfe8412b8de36a2e618c7672', title: 'US major cities', note: 'With population' }, { id: 'ece08608f53949a4a4ee827fd5c30da1', title: 'Latitude and longitude', note: 'Grid lines' },
];
export const ATLAS_GROUP = '47dd57c9a59d458c86d3d6b978560088';
