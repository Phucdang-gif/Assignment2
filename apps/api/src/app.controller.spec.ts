import { ServiceUnavailableException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaService } from './prisma/prisma.service';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return welcome message', () => {
      expect(appController.getHello()).toBe('Welcome to BrewLite API');
    });

    it('should return health status ok', async () => {
      const health = await appController.getHealth();
      expect(health.status).toBe('ok');
      expect(health).toHaveProperty('timestamp');
      expect(health).toHaveProperty('uptime');
      expect(health.info).toEqual({ database: { status: 'up' } });
    });

    it('should throw 503 ServiceUnavailableException when database is down', async () => {
      const mockPrisma = {
        $queryRaw: jest.fn().mockRejectedValue(new Error('DB connection lost')),
      };
      const serviceWithFailingDb = new AppService(mockPrisma as unknown as PrismaService);
      const controllerWithFailingDb = new AppController(serviceWithFailingDb);

      await expect(controllerWithFailingDb.getHealth()).rejects.toThrow(
        ServiceUnavailableException,
      );
    });
  });
});
