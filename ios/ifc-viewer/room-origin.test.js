import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { IfcAPI } = createRequire(import.meta.url)('web-ifc');

// Eine Wand am Ursprung und ein Raum 20 m daneben.
const space = `#1001=IFCCARTESIANPOINT((20.5,3.,0.));
#1002=IFCAXIS2PLACEMENT3D(#1001,#3,#4);
#1003=IFCLOCALPLACEMENT($,#1002);
#1004=IFCRECTANGLEPROFILEDEF(.AREA.,'R',#11,4.8,5.8);
#1005=IFCEXTRUDEDAREASOLID(#1004,#5,#3,3.);
#1006=IFCSHAPEREPRESENTATION(#7,'Body','SweptSolid',(#1005));
#1007=IFCPRODUCTDEFINITIONSHAPE($,$,(#1006));
#1000=IFCSPACE('5YvctVUKr0kugbFTf53000',$,'R1',$,$,#1003,#1007,'Raum',.ELEMENT.,.INTERNAL.,$);
`;
const ifc = readFileSync(new URL('./tests/wall.ifc.txt', import.meta.url), 'utf8').replace(/ENDSEC;\s*END-ISO/, space + 'ENDSEC;\nEND-ISO');

async function origin(read) {
  const api = new IfcAPI();
  await api.Init();
  const model = api.OpenModel(new TextEncoder().encode(ifc), { COORDINATE_TO_ORIGIN: true });
  read(api, model);
  const room = [...api.GetFlatMesh(model, 1000).geometries.get(0).flatTransformation];
  const matrix = [...api.GetCoordinationMatrix(model)];
  api.CloseModel(model);
  return { room, matrix };
}

test('rooms mode uses the same model origin as the 3D view', async () => {
  const view = await origin((api, model) => api.StreamAllMeshes(model, () => {}));
  const roomsFirst = await origin((api, model) => api.GetFlatMesh(model, 1000));
  assert.notDeepEqual(roomsFirst.matrix, view.matrix, 'web-ifc no longer depends on the read order, the workaround can go');
  // Reihenfolge wie im Raummodus: erst alles wie die 3D-Ansicht, dann die Räume.
  const roomsMode = await origin((api, model) => { api.StreamAllMeshes(model, () => {}); api.GetFlatMesh(model, 1000); });
  assert.deepEqual(roomsMode, view);
  const source = readFileSync(new URL('./viewer.js', import.meta.url), 'utf8');
  const block = source.slice(source.indexOf('if (roomsMode) {'));
  assert.ok(block.indexOf('api.StreamAllMeshes(') < block.indexOf('roomFootprints('));
});
