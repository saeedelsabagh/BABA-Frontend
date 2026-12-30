import React from "react";
import { Checkbox, NativeSelect, TextField } from "@mui/material";

const inputAttributeNames = [
  "step",
  "inputMode",
  "accept",
  "multiple",
  "readOnly",
  "autoComplete",
  "list",
];

export function MuiInput(props) {
  const {
    type = "text",
    className,
    style,
    onChange,
    onBlur,
    value,
    defaultValue,
    checked,
    name,
    id,
    placeholder,
    required,
    disabled,
    // min/max/pattern/maxLength/minLength are intentionally dropped:
    // no front-end value validation anywhere in the app.
    min: _min,
    max: _max,
    step: _step,
    pattern: _pattern,
    maxLength: _maxLength,
    minLength: _minLength,
    inputMode,
    accept,
    multiple,
    readOnly,
    autoComplete,
    list,
    ...rest
  } = props;
  if (type === "checkbox" || type === "radio") {
    return (
      <Checkbox
        className={className}
        style={style}
        type={type}
        name={name}
        id={id}
        checked={checked}
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        required={required}
        disabled={disabled}
      />
    );
  }
  const inputProps = {};
  for (const key of inputAttributeNames) {
    const val = {
      step: type === "number" ? "any" : undefined,
      inputMode,
      accept,
      multiple,
      readOnly,
      autoComplete,
      list,
    }[key];
    if (val !== undefined) inputProps[key] = val;
  }
  return (
    <TextField
      {...rest}
      className={className}
      style={style}
      type={type}
      name={name}
      id={id}
      placeholder={placeholder}
      required={required}
      disabled={disabled}
      value={value}
      defaultValue={defaultValue}
      onChange={onChange}
      onBlur={onBlur}
      inputProps={inputProps}
      variant="outlined"
      size="medium"
    />
  );
}

export function MuiSelect(props) {
  const {
    children,
    className,
    style,
    value,
    defaultValue,
    onChange,
    onBlur,
    name,
    id,
    required,
    disabled,
    ...rest
  } = props;
  return (
    <NativeSelect
      {...rest}
      className={className}
      style={style}
      value={value}
      defaultValue={defaultValue}
      onChange={onChange}
      onBlur={onBlur}
      name={name}
      id={id}
      required={required}
      disabled={disabled}
      inputProps={{ name, id, required, disabled }}
    >
      {children}
    </NativeSelect>
  );
}

export function MuiTextarea(props) {
  const {
    className,
    style,
    value,
    defaultValue,
    onChange,
    onBlur,
    name,
    id,
    placeholder,
    required,
    disabled,
    rows,
    maxLength: _maxLength,
    minLength: _minLength,
    ...rest
  } = props;
  return (
    <TextField
      {...rest}
      className={className}
      style={style}
      multiline
      minRows={rows || 3}
      value={value}
      defaultValue={defaultValue}
      onChange={onChange}
      onBlur={onBlur}
      name={name}
      id={id}
      placeholder={placeholder}
      required={required}
      disabled={disabled}
      variant="outlined"
      size="medium"
    />
  );
}
