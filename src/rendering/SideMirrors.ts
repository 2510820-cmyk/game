import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { MirrorTexture } from "@babylonjs/core/Materials/Textures/mirrorTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Plane } from "@babylonjs/core/Maths/math.plane";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { graphicsFor } from "./GraphicsQuality";

/** The two planar inserts are part of the alloy primitive in both Touring LODs. */
export function attachMirrors(parts: AbstractMesh[], root: TransformNode) {
  const alloy = parts.find(m => m.name.includes("Touring coachwork") && m.material?.name === "Brushed alloy");
  const vertices = alloy?.getVerticesData("position");
  const indices = alloy?.getIndices();
  if (!alloy || !vertices || !indices) return;
  const scene = root.getScene();
  const tier = graphicsFor(scene).tier;
  for (const side of [-1,1]) {
    const normal = new Vector3(-side*.50808,.13697,-.85035).normalize();
    const data = new VertexData();
    const positions: number[] = [], triangles: number[] = [], normals: number[] = [];
    for (let i=0;i<indices.length;i+=3) {
      const tri = [indices[i],indices[i+1],indices[i+2]];
      if (!tri.every(v => {
        const x = side * vertices[v*3], y = vertices[v*3+1], z = vertices[v*3+2];
        return x>.78 && x<.92 && y>.94 && y<1.06 && z>.60 && z<.69;
      })) continue;
      for (const v of tri) {
        triangles.push(positions.length/3);
        positions.push(vertices[v*3]+normal.x*.001,vertices[v*3+1]+normal.y*.001,vertices[v*3+2]+normal.z*.001);
        normals.push(normal.x,normal.y,normal.z);
      }
    }
    if (!triangles.length) continue;
    data.positions=positions; data.indices=triangles; data.normals=normals;
    const pane = new Mesh("touring mirror "+side, scene);
    data.applyToMesh(pane);
    pane.parent = alloy;
    pane.isPickable = false;
    const surface = new StandardMaterial("silvered mirror "+side,scene);
    surface.backFaceCulling = false;
    surface.diffuseColor = Color3.Black();
    surface.specularColor = Color3.Black();
    pane.material = surface;
    const mirror = new MirrorTexture("live side view "+side,tier==="ultra"?384:tier==="mobile"?96:192,scene,false);
    mirror.refreshRate = tier==="mobile"?8:tier==="ultra"?2:4;
    mirror.renderListPredicate = mesh => mesh.isVisible && !mesh.isDescendantOf(root) && mesh !== pane;
    surface.reflectionTexture = mirror;
    const center = new Vector3(side*.8565,.997,.6403);
    const worldCenter = new Vector3(), worldNormal = new Vector3();
    const observer = scene.onBeforeRenderObservable.add(() => {
      const matrix = alloy.computeWorldMatrix();
      Vector3.TransformCoordinatesToRef(center,matrix,worldCenter);
      // At a distance the original alloy insert covers only a few pixels.
      // Omit its second scene render until the glass can resolve nearby detail.
      const eye = scene.activeCamera?.globalPosition;
      pane.setEnabled(!!eye && Vector3.DistanceSquared(eye,worldCenter) < (tier === "mobile" ? 25 : 100));
      Vector3.TransformNormalToRef(normal,matrix,worldNormal);
      worldNormal.normalize().scaleInPlace(-1);
      Plane.FromPositionAndNormalToRef(worldCenter,worldNormal,mirror.mirrorPlane);
    });
    root.onDisposeObservable.addOnce(() => {
      scene.onBeforeRenderObservable.remove(observer);
      mirror.dispose(); surface.dispose(); pane.dispose();
    });
  }
}
