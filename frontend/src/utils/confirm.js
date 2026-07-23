import { Alert, Platform } from "react-native";

// A confirm dialog that actually works everywhere. React Native's Alert.alert
// only renders a single OK button on web (button callbacks never fire), so for
// destructive actions we fall back to the browser's native window.confirm there
// and use the nicer native Alert sheet on iOS/Android.
export function confirmAction({
  title,
  message = "",
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = true,
  onConfirm,
}) {
  if (Platform.OS === "web") {
    const ok = window.confirm([title, message].filter(Boolean).join("\n\n"));
    if (ok) onConfirm?.();
    return;
  }
  Alert.alert(title, message, [
    { text: cancelLabel, style: "cancel" },
    { text: confirmLabel, style: destructive ? "destructive" : "default", onPress: () => onConfirm?.() },
  ]);
}
