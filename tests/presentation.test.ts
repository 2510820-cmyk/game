import {expect,it} from "vitest";
import {readPreferences} from "../src/ui/Preferences";
it("restores each supported presentation preference without importing corrupt fields",()=>{
  const saved=readPreferences('{"shadow":"off","tier":"invented","defaultView":"orbit","hudOpacity":0,"mapVisible":false,"dashSize":1.2}',"balanced");
  expect(saved).toMatchObject({shadow:"off",tier:"balanced",defaultView:"orbit",hudOpacity:1,mapVisible:false,dashSize:1.2});
  expect(readPreferences('{"fxaa":null,"resolution":"1","tone":0}',"high")).toMatchObject({fxaa:"auto",tone:true,resolution:1,tier:"high"});
  expect(readPreferences("broken","mobile")).toEqual(readPreferences(null,"mobile"));
});
