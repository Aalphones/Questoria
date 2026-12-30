/** Disclosure policy is independent from map or gameplay input. A collapsed phone drawer
 * opens its already-selected section instead of toggling it off. Desktop keeps existing toggles. */
export function shellDisclosure(compact:boolean,current:boolean,drawerOpen:boolean):{togglePanel:boolean;drawerOpen:boolean}{
  return {togglePanel:!compact||!current||drawerOpen,drawerOpen:!compact||!current||!drawerOpen};
}

export const toggleDisclosure=(open:boolean):boolean=>!open;
