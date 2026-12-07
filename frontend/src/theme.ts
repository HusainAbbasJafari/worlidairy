// Brand colours, taken from the Worli Dairy logo and website imagery.
export const colors = {
  navy: '#111b53',
  cream: '#fbf6ec',
  gold: '#f2a93b',
  orange: '#e8732a',
  white: '#ffffff',
  text: '#1d2340',
  muted: '#6b7088',
  border: '#e9dfc9',
  success: '#2e9e5b',
  danger: '#c8402f',

  // The light, fresh look of the customer app: milk blue and butter yellow.
  page: '#f6faff',
  sky: '#d4ebff',
  skyDeep: '#b5dbff',
  sun: '#ffd43b',
  sunDeep: '#f5b800',
  coral: '#ff7457',
  mint: '#22b573',
  ink: '#1b2240',
  line: '#e6ecf5',
};

/** Soft background tints, one per product family and per banner. */
export const pastels = {
  butter: '#fff4c7',
  peach: '#ffe4da',
  mint: '#dbf6e9',
  lavender: '#ece8ff',
  sky: '#ddefff',
  rose: '#ffe2ec',
};

export const shadow = { boxShadow: '0px 6px 20px rgba(27, 34, 64, 0.08)' };

/** Header style shared by every stack of screens. */
export const stackOptions = {
  headerTitleAlign: 'center' as const,
  headerStyle: { backgroundColor: colors.navy },
  headerTintColor: colors.white,
  contentStyle: { backgroundColor: colors.cream },
};
