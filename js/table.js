// Hình học bàn dùng chung cho vật lý, đồ hoạ, AI. Đơn vị mét. Trục: x dọc bàn, z ngang bàn, y hướng lên.
// Mặt nỉ ở y = 0. Tâm bàn ở gốc toạ độ. Bi đứng yên có y = R.
(function (B) {
  'use strict';
  const R = 0.028575, MASS = 0.170;
  const SIZES = {
    '9ft': { name: 'Bàn 9 ft', a: 1.27, b: 0.635 },
    '8ft': { name: 'Bàn 8 ft', a: 1.12, b: 0.56 },
    '7ft': { name: 'Bàn 7 ft', a: 0.99, b: 0.495 }
  };
  // Độ rộng miệng lỗ (m): [góc, giữa]
  const MOUTHS = {
    easy: { name: 'Rộng (giải trí)', corner: 0.127, side: 0.137 },
    standard: { name: 'Tiêu chuẩn WPA', corner: 0.1165, side: 0.130 },
    pro: { name: 'Siết (thi đấu pro)', corner: 0.108, side: 0.124 }
  };
  const rad = d => d * Math.PI / 180;

  function make(opts) {
    opts = opts || {};
    const size = SIZES[opts.size] ? opts.size : '9ft';
    const pocket = MOUTHS[opts.pocket] ? opts.pocket : 'standard';
    const { a, b } = SIZES[size], mouth = MOUTHS[pocket];
    const depth = 0.05;                       // bề ngang cao su băng, từ mũi băng tới gỗ
    const m = mouth.corner / Math.SQRT2;      // mũi hàm góc cách góc lý thuyết
    const s = mouth.side / 2;
    const tc = rad(38), ts = rad(76);         // góc xoay của mặt hàm so với băng (142° và 104°)
    const lc = depth / Math.sin(tc), ls = depth / Math.sin(ts);
    const holeR = 0.062;
    const pockets = [];
    const cc = (holeR - (mouth.corner / 2 - 0.035)) / Math.SQRT2; // thềm (shelf) 35 mm
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]])
      pockets.push({ id: pockets.length, kind: 'corner', x: sx * (a + cc), z: sz * (b + cc), r: holeR,
        aimX: sx * (a - m / 2), aimZ: sz * (b - m / 2), sx, sz, mouth: mouth.corner });
    for (const sz of [-1, 1])
      pockets.push({ id: pockets.length, kind: 'side', x: 0, z: sz * (b + 0.005 + holeR), r: holeR,
        aimX: 0, aimZ: sz * b, sx: 0, sz, mouth: mouth.side });

    // Mỗi băng là polyline 4 điểm: [đuôi hàm, mũi hàm, mũi hàm, đuôi hàm]. Đi theo mũi băng (y = noseH).
    const cushions = [];
    const add = (name, pts) => cushions.push({ id: cushions.length, name, pts });
    for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
      add('long', [
        { x: sx * (s - ls * Math.cos(ts)), z: sz * (b + depth) },
        { x: sx * s, z: sz * b },
        { x: sx * (a - m), z: sz * b },
        { x: sx * (a - m + lc * Math.cos(tc)), z: sz * (b + depth) }
      ]);
    }
    for (const sx of [-1, 1]) add('short', [
      { x: sx * (a + depth), z: -(b - m + lc * Math.cos(tc)) },
      { x: sx * a, z: -(b - m) },
      { x: sx * a, z: (b - m) },
      { x: sx * (a + depth), z: (b - m + lc * Math.cos(tc)) }
    ]);
    // Đoạn thẳng phục vụ va chạm: n là pháp tuyến đơn vị hướng VÀO phía bi có thể tới.
    const segments = [];
    for (const c of cushions) for (let i = 0; i < 3; i++) {
      const p = c.pts[i], q = c.pts[i + 1], dx = q.x - p.x, dz = q.z - p.z, L = Math.hypot(dx, dz);
      let nx = -dz / L, nz = dx / L;
      // khối cao su nằm về phía trọng tâm của đa giác băng -> pháp tuyến hướng ra xa nó
      const gx = c.pts.reduce((t, o) => t + o.x, 0) / 4, gz = c.pts.reduce((t, o) => t + o.z, 0) / 4;
      if ((p.x - gx) * nx + (p.z - gz) * nz < 0) { nx = -nx; nz = -nz; }
      segments.push({ cushion: c.id, kind: i === 1 ? 'rail' : 'jaw', x1: p.x, z1: p.z, x2: q.x, z2: q.z, len: L, nx, nz });
    }
    return {
      size, pocket, name: SIZES[size].name, a, b, R, mass: MASS,
      noseH: 0.635 * 2 * R, railTop: 0.040, cushionDepth: depth, railWidth: 0.125, // gỗ tính từ hết cao su ra ngoài
      bedHeight: 0.79,                         // mặt nỉ cách sàn
      headX: -a / 2, footX: a / 2,             // vạch đầu bàn / chấm chân bàn; phá bi từ -x về +x
      pockets, cushions, segments
    };
  }
  B.Table = { R, MASS, SIZES, MOUTHS, make };
})(globalThis.Bida = globalThis.Bida || {});
