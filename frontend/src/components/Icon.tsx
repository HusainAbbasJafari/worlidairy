import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { ColorValue } from 'react-native';
import { colors } from '@/theme';

// SF Symbols on iOS, Material Symbols on Android and the web.
const icons = {
  home: { ios: 'house.fill', android: 'home', web: 'home' },
  shop: { ios: 'storefront', android: 'storefront', web: 'storefront' },
  calendar: { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' },
  person: { ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' },
  wallet: { ios: 'wallet.pass', android: 'account_balance_wallet', web: 'account_balance_wallet' },
  location: { ios: 'location.fill', android: 'location_on', web: 'location_on' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  back: { ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' },
  forward: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  plus: { ios: 'plus', android: 'add', web: 'add' },
  minus: { ios: 'minus', android: 'remove', web: 'remove' },
  check: { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' },
  clock: { ios: 'clock', android: 'schedule', web: 'schedule' },
  lock: { ios: 'lock.fill', android: 'lock', web: 'lock' },
  info: { ios: 'info.circle', android: 'info', web: 'info' },
  warning: { ios: 'exclamationmark.triangle', android: 'warning', web: 'warning' },
  error: { ios: 'xmark.octagon', android: 'error', web: 'error' },
  truck: { ios: 'shippingbox', android: 'local_shipping', web: 'local_shipping' },
  pause: { ios: 'pause.circle', android: 'pause_circle', web: 'pause_circle' },
  edit: { ios: 'pencil', android: 'edit', web: 'edit' },
  logout: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' },
  leaf: { ios: 'leaf.fill', android: 'eco', web: 'eco' },
  sun: { ios: 'sunrise.fill', android: 'wb_twilight', web: 'wb_twilight' },
  bag: { ios: 'bag.fill', android: 'shopping_bag', web: 'shopping_bag' },
  heart: { ios: 'heart.fill', android: 'favorite', web: 'favorite' },
  star: { ios: 'star.fill', android: 'star', web: 'star' },
  call: { ios: 'phone.fill', android: 'call', web: 'call' },
  map: { ios: 'map.fill', android: 'map', web: 'map' },
  sync: { ios: 'arrow.triangle.2.circlepath', android: 'sync', web: 'sync' },
  offline: { ios: 'wifi.slash', android: 'wifi_off', web: 'wifi_off' },
  synced: { ios: 'checkmark.icloud', android: 'cloud_done', web: 'cloud_done' },
  settings: { ios: 'gearshape.fill', android: 'settings', web: 'settings' },
  people: { ios: 'person.2.fill', android: 'group', web: 'group' },
  chart: { ios: 'chart.bar.fill', android: 'bar_chart', web: 'bar_chart' },
  box: { ios: 'shippingbox.fill', android: 'inventory_2', web: 'inventory_2' },
  rider: { ios: 'bicycle', android: 'two_wheeler', web: 'two_wheeler' },
  tag: { ios: 'tag.fill', android: 'sell', web: 'sell' },
  up: { ios: 'chevron.up', android: 'keyboard_arrow_up', web: 'keyboard_arrow_up' },
  down: { ios: 'chevron.down', android: 'keyboard_arrow_down', web: 'keyboard_arrow_down' },
  download: { ios: 'square.and.arrow.down', android: 'download', web: 'download' },
  mail: { ios: 'envelope.fill', android: 'mail', web: 'mail' },
  key: { ios: 'key.fill', android: 'key', web: 'key' },
  camera: { ios: 'camera.fill', android: 'photo_camera', web: 'photo_camera' },
  image: { ios: 'photo.fill', android: 'image', web: 'image' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  gift: { ios: 'gift.fill', android: 'redeem', web: 'redeem' },
  flame: { ios: 'flame.fill', android: 'local_fire_department', web: 'local_fire_department' },
  medal: { ios: 'medal.fill', android: 'military_tech', web: 'military_tech' },
  work: { ios: 'briefcase.fill', android: 'work', web: 'work' },
  help: { ios: 'questionmark.circle', android: 'help', web: 'help' },
  shield: { ios: 'checkmark.shield.fill', android: 'verified_user', web: 'verified_user' },
  pin: { ios: 'mappin.and.ellipse', android: 'my_location', web: 'my_location' },
  trash: { ios: 'trash', android: 'delete', web: 'delete' },
} satisfies Record<string, SymbolViewProps['name']>;

export type IconName = keyof typeof icons;

export function Icon({ name, size = 22, color = colors.ink }: { name: IconName; size?: number; color?: ColorValue }) {
  return <SymbolView name={icons[name]} size={size} tintColor={color} />;
}
