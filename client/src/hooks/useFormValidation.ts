import { useCallback, useState, type FormEvent } from "react";

export type FieldValidator<TValue, TValues> = (
  value: TValue,
  values: TValues
) => string | undefined;

export type ValidationSchema<TValues extends Record<string, string>> = {
  [K in keyof TValues]?: Array<FieldValidator<TValues[K], TValues>>;
};

export const validators = {
  required:
    (message = "This field is required."): FieldValidator<string, Record<string, string>> =>
    (value) =>
      value.trim() ? undefined : message,

  email:
    (
      message = "Please enter a valid email address."
    ): FieldValidator<string, Record<string, string>> =>
    (value) =>
      !value.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) ? undefined : message,

  phone:
    (
      message = "Please enter a valid 10-digit mobile number."
    ): FieldValidator<string, Record<string, string>> =>
    (value) =>
      !value.trim() || /^[6-9]\d{9}$/.test(value.replace(/\s+/g, "")) ? undefined : message,

  minLength:
    (min: number, message?: string): FieldValidator<string, Record<string, string>> =>
    (value) =>
      !value.trim() || value.trim().length >= min
        ? undefined
        : (message ?? `Must be at least ${min} characters.`),

  maxLength:
    (max: number, message?: string): FieldValidator<string, Record<string, string>> =>
    (value) =>
      value.length <= max ? undefined : (message ?? `Must be ${max} characters or fewer.`),
};

export function useFormValidation<TValues extends Record<string, string>>(
  initialValues: TValues,
  schema: ValidationSchema<TValues>
) {
  const [values, setValues] = useState<TValues>(initialValues);
  const [errors, setErrors] = useState<Partial<Record<keyof TValues, string>>>({});
  const [touched, setTouched] = useState<Partial<Record<keyof TValues, boolean>>>({});

  const validateField = useCallback(
    <K extends keyof TValues>(
      field: K,
      value: TValues[K],
      allValues: TValues
    ): string | undefined => {
      const rules = schema[field];
      if (!rules) return undefined;
      for (const rule of rules) {
        const message = rule(value, allValues);
        if (message) return message;
      }
      return undefined;
    },
    [schema]
  );

  const setFieldValue = useCallback(
    <K extends keyof TValues>(field: K, value: TValues[K]) => {
      setValues((prev) => {
        const next = { ...prev, [field]: value };
        if (touched[field]) {
          const error = validateField(field, value, next);
          setErrors((prevErrors) => ({ ...prevErrors, [field]: error }));
        }
        return next;
      });
    },
    [touched, validateField]
  );

  const handleBlur = useCallback(
    <K extends keyof TValues>(field: K) => {
      setTouched((prev) => ({ ...prev, [field]: true }));
      const error = validateField(field, values[field], values);
      setErrors((prev) => ({ ...prev, [field]: error }));
    },
    [validateField, values]
  );

  const validateAll = useCallback((): boolean => {
    const nextErrors: Partial<Record<keyof TValues, string>> = {};
    const nextTouched: Partial<Record<keyof TValues, boolean>> = {};
    let isValid = true;

    (Object.keys(initialValues) as Array<keyof TValues>).forEach((field) => {
      nextTouched[field] = true;
      const err = validateField(field, values[field], values);
      if (err) {
        nextErrors[field] = err;
        isValid = false;
      }
    });

    setTouched(nextTouched);
    setErrors(nextErrors);
    return isValid;
  }, [initialValues, validateField, values]);

  const handleSubmit = useCallback(
    (onValid: (cleanValues: TValues) => void | Promise<void>) =>
      async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!validateAll()) return;
        await onValid(values);
      },
    [validateAll, values]
  );

  const reset = useCallback(() => {
    setValues(initialValues);
    setErrors({});
    setTouched({});
  }, [initialValues]);

  return {
    values,
    errors,
    touched,
    setFieldValue,
    handleBlur,
    validateAll,
    handleSubmit,
    reset,
  };
}
