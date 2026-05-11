import { ActionSheetIOS, Alert, Platform } from 'react-native';

type Action = {
  text: string;
  onPress: () => void;
};

type ActionSheetOptions = {
  title: string;
  cancelText: string;
  actions: Action[];
};

export function showMediaActionSheet({ title, cancelText, actions }: ActionSheetOptions) {
  if (Platform.OS === 'ios') {
    const options = [...actions.map((action) => action.text), cancelText];
    const cancelButtonIndex = options.length - 1;
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title,
        options,
        cancelButtonIndex,
      },
      (buttonIndex) => {
        if (buttonIndex === cancelButtonIndex) return;
        actions[buttonIndex]?.onPress();
      }
    );
    return;
  }

  Alert.alert(title, undefined, [
    ...actions.map((action) => ({ text: action.text, onPress: action.onPress })),
    { text: cancelText, style: 'cancel' },
  ]);
}
