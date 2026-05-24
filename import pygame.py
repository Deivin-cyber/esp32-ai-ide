import pygame
import random
import math
import time

# Initialize Pygame
pygame.init()

# Screen settings
SCREEN_WIDTH = 800
SCREEN_HEIGHT = 600
screen = pygame.display.set_mode((SCREEN_WIDTH, SCREEN_HEIGHT))
pygame.display.set_caption("🔥 Smoke Detector Simulation 🔥")

# Colors
WHITE = (255, 255, 255)
BLACK = (0, 0, 0)
RED = (255, 0, 0)
GREEN = (0, 255, 0)
ORANGE = (255, 165, 0)
DARK_GRAY = (50, 50, 50)
LIGHT_GRAY = (200, 200, 200)
SMOKE_COLOR = (150, 150, 160)
YELLOW = (255, 255, 0)

# Font
font_large = pygame.font.Font(None, 48)
font_medium = pygame.font.Font(None, 32)
font_small = pygame.font.Font(None, 24)

# Smoke Particle Class
class SmokeParticle:
    def __init__(self, x, y):
        self.x = x
        self.y = y
        self.size = random.randint(20, 50)
        self.speed_y = random.uniform(-2, -0.5)
        self.speed_x = random.uniform(-0.5, 0.5)
        self.alpha = random.randint(100, 200)
        self.lifetime = random.randint(100, 200)
        self.age = 0
        
    def update(self):
        self.x += self.speed_x
        self.y += self.speed_y
        self.age += 1
        self.alpha = max(0, self.alpha - 1)
        self.size += 0.1
        
    def draw(self, surface):
        if self.alpha > 0:
            smoke_surface = pygame.Surface((self.size * 2, self.size * 2), pygame.SRCALPHA)
            pygame.draw.circle(smoke_surface, (*SMOKE_COLOR, self.alpha), 
                             (self.size, self.size), self.size)
            surface.blit(smoke_surface, (int(self.x - self.size), int(self.y - self.size)))

# Fire Class
class Fire:
    def __init__(self, x, y):
        self.x = x
        self.y = y
        self.particles = []
        self.intensity = 0
        
    def update(self):
        self.intensity = min(100, self.intensity + 0.5)
        # Add smoke particles
        if random.random() < 0.3:
            self.particles.append(SmokeParticle(
                self.x + random.randint(-30, 30),
                self.y + random.randint(-20, 20)
            ))
        
        # Update particles
        for particle in self.particles:
            particle.update()
        
        # Remove dead particles
        self.particles = [p for p in self.particles if p.age < p.lifetime]
    
    def draw(self, surface):
        # Draw fire
        for i in range(5):
            offset = math.sin(time.time() * 10 + i) * 10
            flame_height = 30 + self.intensity // 3
            points = [
                (self.x - 20 + i * 10, self.y),
                (self.x - 15 + i * 10 + offset, self.y - flame_height + i * 5),
                (self.x - 10 + i * 10, self.y)
            ]
            color = (
                255,
                random.randint(100, 200),
                0
            )
            pygame.draw.polygon(surface, color, points)
        
        # Draw smoke
        for particle in self.particles:
            particle.draw(surface)

# Smoke Detector Class
class SmokeDetector:
    def __init__(self, x, y):
        self.x = x
        self.y = y
        self.width = 100
        self.height = 60
        self.smoke_level = 0
        self.is_alarming = False
        self.alarm_time = 0
        
    def detect_smoke(self, particles):
        # Count particles near detector
        nearby = 0
        for p in particles:
            distance = math.sqrt((p.x - self.x) ** 2 + (p.y - self.y) ** 2)
            if distance < 200:
                nearby += 1
        
        self.smoke_level = min(100, nearby * 2)
        
        if self.smoke_level > 50:
            self.is_alarming = True
            self.alarm_time = pygame.time.get_ticks()
    
    def draw(self, surface):
        # Detector body
        pygame.draw.rect(surface, WHITE, (self.x - self.width//2, self.y - self.height//2,
                                          self.width, self.height), border_radius=10)
        pygame.draw.rect(surface, DARK_GRAY, (self.x - self.width//2, self.y - self.height//2,
                                              self.width, self.height), 3, border_radius=10)
        
        # Status LED
        if self.is_alarming:
            led_color = RED if (pygame.time.get_ticks() // 300) % 2 == 0 else ORANGE
        elif self.smoke_level > 20:
            led_color = YELLOW
        else:
            led_color = GREEN
        pygame.draw.circle(surface, led_color, (self.x, self.y), 10)
        
        # Smoke level indicator
        indicator_width = 80
        indicator_height = 10
        indicator_x = self.x - indicator_width // 2
        indicator_y = self.y + 15
        
        pygame.draw.rect(surface, DARK_GRAY, (indicator_x, indicator_y,
                                              indicator_width, indicator_height), border_radius=5)
        fill_width = int((self.smoke_level / 100) * indicator_width)
        if fill_width > 0:
            color = GREEN if self.smoke_level < 30 else YELLOW if self.smoke_level < 60 else RED
            pygame.draw.rect(surface, color, (indicator_x, indicator_y,
                                              fill_width, indicator_height), border_radius=5)
        
        # Label
        label = font_small.render("SMOKE DETECTOR", True, BLACK)
        screen.blit(label, (self.x - label.get_width()//2, self.y - self.height//2 - 20))

class Button:
    def __init__(self, x, y, width, height, text, color):
        self.rect = pygame.Rect(x, y, width, height)
        self.text = text
        self.color = color
        self.hovered = False
        
    def draw(self, surface):
        mouse_pos = pygame.mouse.get_pos()
        self.hovered = self.rect.collidepoint(mouse_pos)
        
        actual_color = tuple(min(255, c + 30) for c in self.color) if self.hovered else self.color
        
        pygame.draw.rect(surface, actual_color, self.rect, border_radius=10)
        pygame.draw.rect(surface, BLACK, self.rect, 2, border_radius=10)
        
        text_surf = font_medium.render(self.text, True, WHITE)
        text_rect = text_surf.get_rect(center=self.rect.center)
        surface.blit(text_surf, text_rect)
    
    def is_clicked(self, event):
        return event.type == pygame.MOUSEBUTTONDOWN and self.rect.collidepoint(event.pos)

def main():
    clock = pygame.time.Clock()
    running = True
    
    # Create objects
    fire = Fire(400, 350)
    detector = SmokeDetector(400, 150)
    
    # UI Buttons
    start_fire_btn = Button(50, 500, 150, 50, "Start Fire", (255, 69, 0))
    extinguish_btn = Button(220, 500, 150, 50, "Extinguish", (0, 128, 255))
    reset_btn = Button(600, 500, 150, 50, "Reset", (128, 128, 128))
    
    simulation_running = False
    alarm_count = 0
    
    while running:
        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                running = False
            
            if start_fire_btn.is_clicked(event):
                simulation_running = True
                fire.intensity = 0
                
            if extinguish_btn.is_clicked(event):
                simulation_running = False
                fire.particles.clear()
                fire.intensity = 0
                detector.smoke_level = 0
                detector.is_alarming = False
                
            if reset_btn.is_clicked(event):
                fire.particles.clear()
                fire.intensity = 0
                detector.smoke_level = 0
                detector.is_alarming = False
                alarm_count = 0
                simulation_running = False
        
        # Update
        if simulation_running:
            fire.update()
            all_particles = fire.particles
            detector.detect_smoke(all_particles)
            if detector.is_alarming:
                alarm_count += 1
        
        # Draw
        screen.fill(LIGHT_GRAY)
        
        # Draw room/background
        pygame.draw.rect(screen, WHITE, (50, 100, 700, 380), border_radius=20)
        pygame.draw.rect(screen, DARK_GRAY, (50, 100, 700, 380), 3, border_radius=20)
        
        # Draw ceiling line
        pygame.draw.line(screen, DARK_GRAY, (50, 100), (750, 100), 5)
        
        # Draw fire if active
        if simulation_running:
            fire.draw(screen)
        
        # Draw detector
        detector.draw(screen)
        
        # Draw smoke particles
        for particle in fire.particles:
            particle.draw(screen)
        
        # Draw buttons
        start_fire_btn.draw(screen)
        extinguish_btn.draw(screen)
        reset_btn.draw(screen)
        
        # Draw info panel
        info_panel = pygame.Rect(550, 120, 180, 150)
        pygame.draw.rect(screen, WHITE, info_panel, border_radius=10)
        pygame.draw.rect(screen, DARK_GRAY, info_panel, 2, border_radius=10)
        
        # Info text
        status_text = "ALARM!" if detector.is_alarming else "SAFE" if detector.smoke_level < 30 else "WARNING"
        status_color = RED if detector.is_alarming else GREEN if detector.smoke_level < 30 else YELLOW
        
        status_surf = font_medium.render(f"Status: {status_text}", True, status_color)
        screen.blit(status_surf, (565, 135))
        
        smoke_surf = font_small.render(f"Smoke Level: {detector.smoke_level}%", True, BLACK)
        screen.blit(smoke_surf, (565, 170))
        
        alarm_surf = font_small.render(f"Alarms: {alarm_count}", True, BLACK)
        screen.blit(alarm_surf, (565, 200))
        
        fire_surf = font_small.render(f"Fire: {'Active' if simulation_running else 'Off'}", True, BLACK)
        screen.blit(fire_surf, (565, 230))
        
        # Instructions
        instructions = [
            "Click 'Start Fire' to begin simulation",
            "Watch smoke rise and trigger detector",
            "Smoke level > 50% triggers alarm!",
            "'Extinguish' clears smoke and resets"
        ]
        
        for i, text in enumerate(instructions):
            text_surf = font_small.render(text, True, DARK_GRAY)
            screen.blit(text_surf, (50, 450 + i * 20))
        
        # Title
        title = font_large.render("SMOKE DETECTOR SIMULATION", True, DARK_GRAY)
        screen.blit(title, (SCREEN_WIDTH // 2 - title.get_width() // 2, 30))
        
        # Alarm warning overlay
        if detector.is_alarming and (pygame.time.get_ticks() // 300) % 2 == 0:
            warning = font_large.render("⚠️ SMOKE DETECTED - FIRE ALARM ⚠️", True, RED)
            screen.blit(warning, (SCREEN_WIDTH // 2 - warning.get_width() // 2, 70))
        
        pygame.display.flip()
        clock.tick(60)
    
    pygame.quit()

if __name__ == "__main__":
    main()
