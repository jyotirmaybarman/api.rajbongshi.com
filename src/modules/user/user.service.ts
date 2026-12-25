import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { User } from 'src/modules/user/entities/user.entity';
import { DeepPartial, Repository } from 'typeorm';

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User) private readonly userRepository: Repository<User>,
  ) {}

  async createUser(data: DeepPartial<User>) {
    try {
      const user = this.userRepository.create(data);
      await this.userRepository.save(user);
      return user;
    } catch (err) {
      if (err.code === '23505') {
        throw new ConflictException({
          message: 'email address already exists',
        });
      }
      throw err;
    }
  }

  async getUsers() {
    return await this.userRepository.find();
  }

  async getUserById(id: string): Promise<User | null> {
    return await this.userRepository.findOne({ where: { id } });
  }
  async getUserByEmail(email: string): Promise<User | null> {
    return await this.userRepository.findOne({ where: { email } });
  }

  async getVerifiedUserByEmail(email: string): Promise<User | null> {
    return await this.userRepository.findOne({
      where: { email, is_verified: true },
    });
  }

  async updateUser(id: string, data: Partial<User>) {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) throw new NotFoundException({ message: 'user does not exist' });

    Object.assign(user, data);

    try {
      await this.userRepository.save(user);
      return user;
    } catch (err) {
      if (err.code === '23505') {
        throw new ConflictException({
          message: 'email address already exists',
        });
      }
      throw err;
    }
  }

  async removeUserById(id: string) {
    const user = await this.userRepository.findOne({
      where: {
        id,
      },
    });

    if (!user)
      throw new NotFoundException({
        message: 'user does not exist',
      });

    await this.userRepository.remove(user);

    return user;
  }
}
