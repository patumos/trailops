import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useThemeColor } from '@/hooks/use-theme-color';

export type Option = {
  value: string;
  label: string;
};

type OptionGroupProps = {
  value: string;
  options: Option[];
  onChange: (value: string) => void;
};

export function OptionGroup({ value, options, onChange }: OptionGroupProps) {
  const borderColor = useThemeColor({}, 'border');
  const activeColor = useThemeColor({}, 'button');

  return (
    <View style={styles.row}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            style={[
              styles.button,
              { borderColor },
              active && styles.buttonActive,
              active && { backgroundColor: activeColor },
            ]}
          >
            <ThemedText type="defaultSemiBold">{option.label}</ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  button: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  buttonActive: {
    borderWidth: 1,
  },
});
