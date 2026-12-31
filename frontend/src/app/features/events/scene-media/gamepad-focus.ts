import {BoardNavigation,type BoardNavigationOptions} from '../assembly/board-navigation';

/** Scene actors and workbenches use one standard-pad focus contract. */
export function bindGamepadFocus(host:HTMLElement,options:BoardNavigationOptions|(()=>boolean)={}):()=>void{
  return new BoardNavigation(host,false,options).attach();
}
