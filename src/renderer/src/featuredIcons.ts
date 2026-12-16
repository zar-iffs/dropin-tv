// Pictures for the featured apps, bundled with DropIn TV: Tuck-In TV draws its icon as a vector, which the
// APK reader can't turn into a picture.
import tuckin from './assets/featured/tuckin-tv.png'

export const featuredIconById: Record<string, string> = { 'tuckin-tv': tuckin }
export const featuredIconByPackage: Record<string, string> = { 'my.tuckin.tv': tuckin }
