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
};

/** Header style shared by every stack of screens. */
export const stackOptions = {
  headerTitleAlign: 'center' as const,
  headerStyle: { backgroundColor: colors.navy },
  headerTintColor: colors.white,
  contentStyle: { backgroundColor: colors.cream },
};
