import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  type ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTheme, radiusSm } from '../theme';
import { MONTHS, todayStr } from '../core/format';
import { Icon, type IconName } from './Icon';
import { PressableScale, ButtonSpinner, useDelayedFlag } from './motion';

function tap() {
  Haptics.selectionAsync().catch(() => {});
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  busy,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'ghost' | 'danger';
  busy?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  const spin = useDelayedFlag(!!busy, 140); // web: spinner joins the label after 140ms
  // iOS button styles: filled (prominent), tinted (secondary / destructive).
  const bg =
    variant === 'primary' ? colors.accent : variant === 'danger' ? colors.redBg : colors.accentBg;
  const fg = variant === 'primary' ? '#ffffff' : variant === 'danger' ? colors.red : colors.accent;
  return (
    <PressableScale
      onPress={() => {
        tap();
        onPress();
      }}
      disabled={busy || disabled}
      android_ripple={{ color: colors.border2 }}
      style={[
        {
          backgroundColor: bg,
          borderRadius: 14,
          borderCurve: 'continuous',
          paddingVertical: 13,
          paddingHorizontal: 16,
          minHeight: 50,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: busy ? 0.85 : disabled ? 0.55 : 1,
          flexDirection: 'row',
          gap: 8,
        },
        style,
      ]}
    >
      {spin ? <ButtonSpinner color={fg} /> : null}
      <Text style={{ color: fg, fontWeight: '600', fontSize: 17 }}>{label}</Text>
    </PressableScale>
  );
}

/** iOS/Android-native list row with leading icon + trailing chevron. */
export function ListRow({
  icon,
  label,
  sublabel,
  onPress,
  first,
  tone,
  right,
}: {
  icon?: IconName;
  label: string;
  sublabel?: string;
  onPress: () => void;
  first?: boolean;
  tone?: 'default' | 'danger' | 'accent';
  right?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const color = tone === 'danger' ? colors.red : tone === 'accent' ? colors.accent : colors.text;
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      android_ripple={{ color: colors.border2 }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 16,
        minHeight: 48,
        backgroundColor: pressed && Platform.OS === 'ios' ? colors.bg3 : 'transparent',
      })}
    >
      {/* Settings-style icon tile */}
      {icon ? (
        <View
          style={{
            width: 30,
            height: 30,
            borderRadius: 7,
            borderCurve: 'continuous',
            backgroundColor: tone === 'danger' ? colors.red : colors.accent,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={icon} size={18} color="#ffffff" />
        </View>
      ) : null}
      {/* Hairline separator inset past the icon, like UITableView */}
      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingVertical: 11,
          minHeight: 48,
          borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
          borderTopColor: colors.border,
        }}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ color, fontSize: 17 }}>{label}</Text>
          {sublabel ? (
            <Text style={{ color: colors.text2, fontSize: 13, marginTop: 1 }}>{sublabel}</Text>
          ) : null}
        </View>
        {right ?? <Icon name="chevron" size={16} color={colors.text3} />}
      </View>
    </Pressable>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.text2, fontSize: 13, paddingLeft: 4 }}>{label}</Text>
      {children}
    </View>
  );
}

export function TextField({
  value,
  onChangeText,
  placeholder,
  keyboardType,
  multiline,
  autoCapitalize,
  secureTextEntry,
}: {
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'numeric' | 'decimal-pad';
  multiline?: boolean;
  autoCapitalize?: 'none' | 'sentences';
  secureTextEntry?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.text3}
      keyboardType={keyboardType}
      multiline={multiline}
      autoCapitalize={autoCapitalize}
      secureTextEntry={secureTextEntry}
      style={{
        backgroundColor: colors.bg3,
        borderRadius: radiusSm,
        borderCurve: 'continuous',
        color: colors.text,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 17,
        minHeight: multiline ? 96 : 46,
        textAlignVertical: multiline ? 'top' : 'center',
      }}
    />
  );
}

export function NumberField({
  value,
  onChangeText,
  placeholder,
}: {
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
}) {
  return (
    <TextField
      value={value}
      onChangeText={(t) => onChangeText(t.replace(/[^0-9.]/g, ''))}
      placeholder={placeholder}
      keyboardType="decimal-pad"
    />
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: colors.bg4,
        borderRadius: 9,
        borderCurve: 'continuous',
        padding: 2,
        flexWrap: 'wrap',
        rowGap: 2,
      }}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => {
              tap();
              onChange(o.value);
            }}
            style={{
              flexGrow: 1,
              flexBasis: options.length > 3 ? '30%' : undefined,
              paddingVertical: 7,
              paddingHorizontal: 10,
              borderRadius: 7,
              borderCurve: 'continuous',
              // selected segment is a raised "thumb", as in UISegmentedControl
              backgroundColor: active ? colors.bg2 : 'transparent',
              alignItems: 'center',
              ...(active
                ? {
                    shadowColor: '#000',
                    shadowOpacity: 0.12,
                    shadowRadius: 3,
                    shadowOffset: { width: 0, height: 1 },
                  }
                : null),
            }}
          >
            <Text style={{ color: colors.text, fontSize: 13, fontWeight: active ? '600' : '500' }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Badge({ text, tone }: { text: string; tone: 'green' | 'amber' | 'red' | 'blue' | 'muted' }) {
  const { colors } = useTheme();
  const map = {
    green: [colors.green, colors.greenBg],
    amber: [colors.amber, colors.amberBg],
    red: [colors.red, colors.redBg],
    blue: [colors.blue, colors.blueBg],
    muted: [colors.text3, colors.bg3],
  } as const;
  const [fg, bg] = map[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 }}>
      <Text style={{ color: fg, fontSize: 11, fontWeight: '600' }}>{text}</Text>
    </View>
  );
}

/** Sheet drag indicator, as on a native UISheetPresentationController. */
function Grabber() {
  const { colors } = useTheme();
  return (
    <View
      style={{
        alignSelf: 'center',
        width: 36,
        height: 5,
        borderRadius: 3,
        backgroundColor: colors.bg5,
        marginBottom: 4,
      }}
    />
  );
}

/* ── Date field ─────────────────────────────────────────── */

export function DateField({
  value,
  onChange,
  minimumDate,
}: {
  value: string; // YYYY-MM-DD
  onChange: (v: string) => void;
  minimumDate?: Date;
}) {
  const { colors } = useTheme();
  const [show, setShow] = useState(false);
  const dateObj = value ? new Date(value + 'T00:00:00') : new Date();

  return (
    <>
      <Pressable
        onPress={() => setShow(true)}
        style={{
          backgroundColor: colors.bg3,
          borderRadius: radiusSm,
          borderCurve: 'continuous',
          paddingHorizontal: 14,
          paddingVertical: 12,
          minHeight: 46,
          justifyContent: 'center',
        }}
      >
        <Text style={{ color: colors.text, fontSize: 16 }}>{value || 'Pick a date'}</Text>
      </Pressable>
      {show && (
        <DateTimePicker
          value={dateObj}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          minimumDate={minimumDate}
          onChange={(event, d) => {
            setShow(Platform.OS === 'ios');
            if (event.type === 'set' && d) onChange(todayStr(d));
            if (Platform.OS === 'android') setShow(false);
          }}
        />
      )}
    </>
  );
}

/* ── Month / Year field ─────────────────────────────────── */

export function MonthYearField({
  month,
  year,
  onChange,
}: {
  month: number;
  year: number;
  onChange: (month: number, year: number) => void;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const now = new Date();
  const years = Array.from({ length: 9 }, (_, i) => now.getFullYear() - 5 + i);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={{
          backgroundColor: colors.bg3,
          borderRadius: radiusSm,
          borderCurve: 'continuous',
          paddingHorizontal: 14,
          paddingVertical: 12,
          minHeight: 46,
          justifyContent: 'center',
        }}
      >
        <Text style={{ color: colors.text, fontSize: 16 }}>
          {MONTHS[month]} {year}
        </Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable
          onPress={() => setOpen(false)}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{
              backgroundColor: colors.bg1,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderCurve: 'continuous',
              padding: 16,
              paddingTop: 8,
              gap: 12,
              maxHeight: '70%',
            }}
          >
            <Grabber />
            <Text style={{ color: colors.text, fontSize: 17, fontWeight: '600', textAlign: 'center' }}>
              Select month
            </Text>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <ScrollView style={{ flex: 1, maxHeight: 260 }}>
                {MONTHS.map((m, i) => (
                  <Pressable
                    key={m}
                    onPress={() => onChange(i, year)}
                    style={{
                      paddingVertical: 10,
                      paddingHorizontal: 12,
                      borderRadius: radiusSm,
                      backgroundColor: i === month ? colors.accentBg : 'transparent',
                    }}
                  >
                    <Text style={{ color: i === month ? colors.accent : colors.text, fontSize: 17, fontWeight: i === month ? '600' : '400' }}>
                      {m}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
              <ScrollView style={{ width: 90, maxHeight: 260 }}>
                {years.map((y) => (
                  <Pressable
                    key={y}
                    onPress={() => onChange(month, y)}
                    style={{
                      paddingVertical: 10,
                      paddingHorizontal: 12,
                      borderRadius: radiusSm,
                      backgroundColor: y === year ? colors.accentBg : 'transparent',
                    }}
                  >
                    <Text style={{ color: y === year ? colors.accent : colors.text, fontSize: 17, fontWeight: y === year ? '600' : '400' }}>
                      {y}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
            <Button label="Done" onPress={() => setOpen(false)} />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

export function PickerField<T extends string>({
  options,
  value,
  onChange,
  placeholder,
}: {
  options: { label: string; value: T }[];
  value: T | '';
  onChange: (v: T) => void;
  placeholder?: string;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={{
          backgroundColor: colors.bg3,
          borderRadius: radiusSm,
          borderCurve: 'continuous',
          paddingHorizontal: 14,
          paddingVertical: 12,
          minHeight: 46,
          justifyContent: 'center',
        }}
      >
        <Text style={{ color: current ? colors.text : colors.text3, fontSize: 16 }}>
          {current?.label ?? placeholder ?? 'Select'}
        </Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable
          onPress={() => setOpen(false)}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{
              backgroundColor: colors.bg1,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderCurve: 'continuous',
              padding: 16,
              paddingTop: 8,
              gap: 4,
              maxHeight: '70%',
            }}
          >
            <Grabber />
            <ScrollView>
              {options.map((o) => (
                <Pressable
                  key={o.value}
                  onPress={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                  style={{
                    paddingVertical: 13,
                    paddingHorizontal: 12,
                    borderRadius: radiusSm,
                    backgroundColor: o.value === value ? colors.accentBg : 'transparent',
                  }}
                >
                  <Text style={{ color: o.value === value ? colors.accent : colors.text, fontSize: 17, fontWeight: o.value === value ? '600' : '400' }}>
                    {o.label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
