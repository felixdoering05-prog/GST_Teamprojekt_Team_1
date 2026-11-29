// Kleines IFC: Jeder Raum ist ein Quader, wahlweise als Extrusion, mit Aussparung oder aus Flächen.
function model(rooms) {
  let id = 100;
  const lines = ["#1=IFCCARTESIANPOINT((0.,0.,0.));", '#2=IFCAXIS2PLACEMENT3D(#1,$,$);', '#3=IFCLOCALPLACEMENT($,#2);', '#4=IFCDIRECTION((0.,0.,1.));'];
  const add = text => { lines.push(`#${++id}=${text};`); return id; };
  const point = (...c) => add(`IFCCARTESIANPOINT((${c.map(v => Number(v).toFixed(4)).join(',')}))`);
  const spaces = rooms.map(({ number, at = [0, 0, 0], size = [4, 3, 2.5], kind = 'rect', parent = 3, guid }, index) => {
    const local = add(`IFCLOCALPLACEMENT(#${parent},#${add(`IFCAXIS2PLACEMENT3D(#${point(...at)},$,$)`)})`);
    const [w, d, h] = size;
    let item;
    if (kind === 'faces' || kind === 'brep') {
      const face = z => add(`IFCFACE((#${add(`IFCFACEOUTERBOUND(#${add(`IFCPOLYLOOP((${[[0, 0], [w, 0], [w, d], [0, d]].map(([x, y]) => '#' + point(x, y, z)).join(',')}))`)},.T.)`)}))`);
      const set = add(`${kind === 'brep' ? 'IFCCLOSEDSHELL' : 'IFCCONNECTEDFACESET'}((#${face(0)},#${face(h)}))`);
      item = add(kind === 'brep' ? `IFCFACETEDBREP(#${set})` : `IFCFACEBASEDSURFACEMODEL((#${set}))`);
    } else if (kind === 'unknown') item = add('IFCBOOLEANRESULT(.UNION.,#1,#1)');
    else {
      const line = (x0, y0, x1, y1) => { const p = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(c => '#' + point(...c)); return add(`IFCPOLYLINE((${[...p, p[0]].join(',')}))`); };
      const profile = kind === 'rect' ? add(`IFCRECTANGLEPROFILEDEF(.AREA.,$,#${add(`IFCAXIS2PLACEMENT2D(#${point(w / 2, d / 2)},$)`)},${w}.,${d}.)`)
        : kind === 'void' ? add(`IFCARBITRARYPROFILEDEFWITHVOIDS(.AREA.,$,#${line(0, 0, w, d)},(#${line(1, 1, 2, 2)}))`)
          : add(`IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,#${line(0, 0, w, d)})`);
      item = add(`IFCEXTRUDEDAREASOLID(#${profile},$,#4,${h})`);
    }
    const shape = add(`IFCPRODUCTDEFINITIONSHAPE($,$,(#${add(`IFCSHAPEREPRESENTATION($,'Body','Any',(#${item}))`)}))`);
    return add(`IFCSPACE('${guid || String(index).padStart(22, 'a')}',$,'${number}',$,$,#${local},#${shape},'Raum',.ELEMENT.,.INTERNAL.,$)`);
  });
  return { content: Buffer.from(`ISO-10303-21;\nHEADER;\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n${lines.join('\n')}\nENDSEC;\nEND-ISO-10303-21;\n`), spaces };
}

module.exports = { model };
