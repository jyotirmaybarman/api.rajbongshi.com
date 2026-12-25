import { ClassConstructor, plainToInstance } from "class-transformer";

export function serializeToDto<T, V extends object | object[]>(
  dtoClass: ClassConstructor<T>,
  data: V
): V extends any[] ? T[] : T {
  return plainToInstance(dtoClass, data, {
    excludeExtraneousValues: true,
  }) as any;
}

