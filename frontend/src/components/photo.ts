import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

/** Photos are shrunk to this width before upload: sharp on any phone, and well under the server's 1.5 MB limit. */
const WIDTH = 800;

/**
 * Lets the person pick a photo (from the camera roll, or the camera when `camera` is set), cropped to a square,
 * then shrinks it to a JPEG. Resolves to its base64 data for upload, or null if they cancelled.
 */
export async function pickPhoto({ camera = false }: { camera?: boolean } = {}): Promise<string | null> {
  const permission = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new Error(camera ? 'Allow camera access to take a photo.' : 'Allow photo access to pick a photo.');

  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 };
  const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;

  const context = ImageManipulator.manipulate(asset.uri);
  if ((asset.width ?? WIDTH) > WIDTH) context.resize({ width: WIDTH });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  if (!saved.base64) throw new Error('That photo could not be read. Try another one.');
  return saved.base64;
}
