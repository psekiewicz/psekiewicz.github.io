// Effects any theme can receive. Every few bars one of them visits; sparks climb while the song builds up.
import { THREE, C, points } from './kit.js';

export function guests([a, b, c], add) {
  const colour = `vec3 g3=s.w<.4?${C(a)}:s.w<.75?${C(b)}:${C(c)};`;
  const main = points(2400, `
  float t=uGuest.y,m=uGuest.x,sd=uGuest.z,on=0.; ${colour}
  if(t<9.){
    if(m<.5){ // drop: fountains go off all around
      float k=floor(s.x*8.),a=k/8.*TAU+sd,n=fract(s.x*8.)*TAU,wait=mod(k,2.)*.18,u=max(t-wait,0.);
      vec3 v=vec3(cos(n)*(.3+s.z*1.5),4.5+s.y*5.5,sin(n)*(.3+s.z*1.5));
      p=vec3(cos(a),0.,sin(a))*5.2+v*u-vec3(0.,4.4,0.)*u*u;
      on=smoothstep(0.,.05,u)*step(0.,p.y)*smoothstep(3.,2.2,t);
    } else if(m<1.5){ // comets circling you
      float k=floor(s.x*5.),lag=s.y*s.y*1.7,a=k/5.*TAU+sd+t*1.7-lag,r=3.1+.7*sin(a*2.+k);
      p=vec3(cos(a)*r,1.8+sin(a*3.+k*1.3)*.9,sin(a)*r)+(vec3(s.z,s.w,fract(s.z*7.))-.5)*lag*.45;
      on=(1.-s.y*.8)*smoothstep(0.,.8,t-lag*.3)*smoothstep(6.5,5.,t);
    } else if(m<2.5){ // one, two, three, four: rings spreading outwards
      float k=floor(s.x*4.),u=t-k*.42,a=s.y*TAU,r=1.4+u*4.2;
      p=vec3(cos(a)*r,.4+k*.95+sin(a*6.+sd)*.12,sin(a)*r);
      on=smoothstep(0.,.12,u)*exp(-max(u,0.)*1.1)*1.3*step(0.,u);
    } else if(m<3.5){ // a double helix climbing around you
      float k=floor(s.x*2.),a=s.y*TAU*2.2+k*3.14159+sd+t*.7,h=s.y*6.;
      p=vec3(cos(a),0.,sin(a))*2.5; p.y=h; p+=(vec3(fract(s.x*9.),s.z,s.w)-.5)*.14;
      on=smoothstep(h-.1,h+.5,t*2.6)*smoothstep(h+.2,h-1.6,(t-3.4)*3.);
    } else { // fireworks, high up
      float k=floor(s.x*4.),u=t-k*.5,a=sd+(k-1.5)*.75,z=s.y*2.-1.,n=s.z*TAU;
      vec3 d=vec3(cos(n)*sqrt(1.-z*z),z,sin(n)*sqrt(1.-z*z));
      p=vec3(sin(a)*8.,5.2+mod(k,2.)*1.6,-cos(a)*8.)+d*(2.6+s.w*.3)*(1.-exp(-max(u,0.)*2.6)); p.y-=max(u,0.)*max(u,0.)*.28;
      on=step(0.,u)*exp(-max(u,0.)*.95)*(.7+.3*sin(u*22.+s.w*50.));
    }
  }
  if(on<.01) p=vec3(0.,-500.,0.);
  size=${add ? '(.035+s.z*.04)' : '(.03+s.z*.05)*min(1.,on*3.)'}; col=vec4(g3,${add ? 'on*uGuest.w' : 'min(1.,on*4.)'});`, { add });

  const rise = points(800, `
  ${colour} float a=s.x*TAU+uRise*.35,r=1.6+s.y*3.4*(1.-uBuild*.45),h=mod(s.z*6.+uRise*(.7+s.w*.6),6.);
  p=vec3(cos(a)*r,h,sin(a)*r);
  float on=smoothstep(s.w*.8,s.w*.8+.2,uBuild)*smoothstep(0.,.5,h)*smoothstep(6.,4.5,h);
  if(on<.01) p=vec3(0.,-500.,0.);
  size=(.018+s.w*.03)*(1.+uBuild); col=vec4(g3,on${add ? '*.9' : ''});`, { add });
  return new THREE.Group().add(main, rise);
}
