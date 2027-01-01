import { validSearchScene } from './search-scene';
import { sampleStageActor } from '../storybook/cinematic-stage';
import { ImageSearchConfig, SceneMotionPoint, ScenePoint, SearchTarget } from '../../../models/content.types';

/**
 * Taugt die aufgelöste Konfiguration überhaupt als Bildsuche? Ohne diese
 * Prüfung zeigte eine kaputte Content-Datei eine leere Aufgabe statt der
 * Fehlermeldung des Gerüsts.
 */
export function isImageSearchConfig(config: unknown): config is ImageSearchConfig {
  const candidate = config as Partial<ImageSearchConfig> | null;
  const targets = candidate?.targets;

  if (typeof candidate?.image !== 'string' || typeof candidate?.question !== 'string') {
    return false;
  }

  if (!Array.isArray(targets) || targets.length === 0 || !targets.every(isSearchTarget)) {
    return false;
  }

  if (typeof candidate.find_all !== 'boolean') {
    return false;
  }

  if (candidate.mode !== undefined && !['search','explore','listen_find'].includes(candidate.mode)) return false;
  const required = targets.filter(t => t.required !== false);
  if (candidate.mode !== 'explore' && required.length === 0) return false;
  if(!validSearchScene(candidate as ImageSearchConfig))return false;
  const findCount = candidate.find_count;

  if (findCount === undefined) {
    return true;
  }

  return Number.isInteger(findCount) && findCount >= 1 && findCount <= required.length;
}

function isSearchTarget(target: unknown): target is SearchTarget {
  const candidate = target as Partial<SearchTarget> | null;

  return (
    typeof candidate?.label === 'string' &&
    typeof candidate?.x === 'number' &&
    typeof candidate?.y === 'number' &&
    typeof candidate?.radius === 'number' &&
    (candidate.motion === undefined || (
      candidate.layer !== undefined &&
      Array.isArray(candidate.motion.waypoints) &&
      candidate.motion.waypoints.length >= 1 && candidate.motion.waypoints.length <= 24 &&
      (candidate.motion.during === undefined || ['follow','disabled'].includes(candidate.motion.during)) &&
      candidate.motion.waypoints.every(p => [p.x,p.y].every(n=>Number.isFinite(n)&&n>=0&&n<=100) &&
        Number.isInteger(p.duration_ms) && p.duration_ms>=100 && p.duration_ms<=10000)
    ))
  );
}

/**
 * Trefferprüfung als reine Funktion. Abstand in Prozent der Bildbreite
 * gerechnet — dasselbe Bezugsmaß wie `radius`, sonst trifft nichts auf hohen
 * Bildern. `heightToWidthRatio` (Bildhöhe / Bildbreite) rechnet die
 * y-Abweichung, die in Prozent der Bildhöhe steckt, in dieselbe Einheit um.
 */
export function hitTarget(
  targets: readonly SearchTarget[],
  xPercent: number,
  yPercent: number,
  heightToWidthRatio: number,
  minimumRadius = 0,
): SearchTarget | null {
  const distance=(target:SearchTarget)=>Math.hypot(target.x-xPercent,(target.y-yPercent)*heightToWidthRatio);
  const exact=targets.filter((target: SearchTarget) => {
      const deltaX = xPercent - target.x;
      const deltaY = (yPercent - target.y) * heightToWidthRatio;

      if (target.shape === 'rectangle' && target.width && target.height) {
        return Math.abs(deltaX) <= target.width / 2 && Math.abs(yPercent - target.y) <= target.height / 2;
      }
      if (target.shape === 'polygon' && target.polygon && target.polygon.length >= 3) {
        let inside = false;
        for (let i = 0, j = target.polygon.length - 1; i < target.polygon.length; j = i++) {
          const [xi, yi] = target.polygon[i], [xj, yj] = target.polygon[j];
          if ((yi > yPercent) !== (yj > yPercent) && xPercent < (xj - xi) * (yPercent - yi) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
      }
      return Math.hypot(deltaX, deltaY) <= target.radius;
    }).sort((a,b)=>distance(a)-distance(b));
  if(exact.length)return exact[0];
  // Small rectangles and polygons also receive a centered finger-sized fallback.
  // Never steal a genuine authored hit in favour of a neighbouring soft radius.
  return minimumRadius>0?targets.filter(t=>distance(t)<=minimumRadius).sort((a,b)=>distance(a)-distance(b))[0]??null:null;
}

/** Bewegung und Treffermitte teilen sich dieselben Bildprozent-Koordinaten. */
export function motionPosition(start: ScenePoint, points: readonly SceneMotionPoint[], elapsed: number): ScenePoint {
  let at=0;
  const keys=points.map(point=>({at_ms:at+=point.duration_ms,x:point.x,y:point.y,easing:'linear' as const}));
  return sampleStageActor({id:'search',sprite:'unused.png',x:start.x,y:start.y,width:1,height:1,z:0,keys},elapsed,at).position;
}

/** Polygonpunkte sind absolute Bildkoordinaten, der Mittelpunkt bewegt sich relativ zur Sprite-Mitte. */
export function translatedTarget(target: SearchTarget, position: ScenePoint | undefined): SearchTarget {
  if (!target.layer || !position) return target;
  const dx=position.x-target.layer.x,dy=position.y-target.layer.y;
  return {...target,x:target.x+dx,y:target.y+dy,
    ...(target.polygon ? {polygon:target.polygon.map(([x,y])=>[x+dx,y+dy] as const)} : {})};
}
