// Integrate light along the first 22 metres of the view ray. The existing
// directional shadow map supplies visibility, including gaps in the canopy.
// Skip the extra texture reads away from the light and on non-PCF renderers.
export function withScattering(fragment: string) {
  const enabled = 'defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF) && NUM_DIR_LIGHT_SHADOWS > 0'
  return `
    #if ${enabled}
      uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];
    #endif
  ` + fragment.replace('#include <opaque_fragment>', `
    #if ${enabled}
      float alignment = dot(-normalize(vViewPosition),directionalLights[0].direction);
      if (alignment > .48) {
        vec3 origin = (directionalShadowMatrix[0]*vec4(cameraPosition,1.)).xyz;
        vec3 ray = vDirectionalShadowCoord[0].xyz-origin;
        float meters = length(vViewPosition);
        float reach = min(22.,meters);
        ray *= reach/max(.01,meters);
        float jitter = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
        float visibility = 0.;
        for (int i=0;i<8;i++) {
          vec3 samplePoint = origin + ray*((float(i)+jitter)/8.);
          visibility += texture(directionalShadowMap[0],samplePoint);
        }
        float phase = smoothstep(.48,1.,alignment);
        outgoingLight += directionalLights[0].color * phase*phase * visibility * reach * .00019;
      }
    #endif
    #include <opaque_fragment>
  `)
}
