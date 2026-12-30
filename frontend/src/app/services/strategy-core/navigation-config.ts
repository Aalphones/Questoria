import type {StrategyConfig} from './simulation';

const projections=new WeakMap<StrategyConfig,StrategyConfig>();
export function terrainConfig(c:StrategyConfig):StrategyConfig{return projections.get(c)??c;}
/** Only immutable actor/local projections with identical physical map and catalogs. */
export function terrainProjection(view:StrategyConfig,source:StrategyConfig):StrategyConfig{
 projections.set(view,terrainConfig(source));return view;
}
