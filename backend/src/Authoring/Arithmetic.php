<?php

declare(strict_types=1);

namespace App\Authoring;

final class Arithmetic
{
    private int $position = 0;

    private function __construct(private readonly array $tokens, private readonly string $path)
    {
    }

    public static function calculate(string $expression, string $path): int
    {
        $text = strtr($expression, ['−' => '-', '·' => '*', '×' => '*', '÷' => '/', ':' => '/']);
        if (mb_strlen($expression) > 100 || !preg_match('~^[0-9()+*/\s-]+$~uD', $text)) {
            throw new DraftError('invalid_expression', $path, hint: 'Bis zu 100 Zeichen aus ganzen Zahlen, Klammern und Grundrechenarten verwenden.');
        }
        preg_match_all('~[0-9]+|[()+*/-]~', $text, $matches);
        $parser = new self($matches[0], $path);
        $result = $parser->sum();
        if ($parser->peek() !== null) {
            $parser->invalid();
        }
        return $result;
    }

    private function peek(): ?string
    {
        return $this->tokens[$this->position] ?? null;
    }

    private function invalid(): never
    {
        throw new DraftError('invalid_expression', $this->path, hint: 'Klammern und ganze Zahlen im Rechenbereich prüfen. Nur ohne Rest und nie durch null teilen.');
    }

    private function integer(int|float $value): int
    {
        return is_int($value) ? $value : $this->invalid();
    }

    private function sum(): int
    {
        $value = $this->product();
        while (in_array($op = $this->peek(), ['+', '-'], true)) {
            ++$this->position;
            $term = $this->product();
            $value = $this->integer($op === '+' ? $value + $term : $value - $term);
        }
        return $value;
    }

    private function product(): int
    {
        $value = $this->factor();
        while (in_array($op = $this->peek(), ['*', '/'], true)) {
            ++$this->position;
            $factor = $this->factor();
            if ($op === '*') {
                $value = $this->integer($value * $factor);
            } elseif (!$factor || ($value === PHP_INT_MIN && $factor === -1) || $value % $factor !== 0) {
                $this->invalid();
            } else {
                $value = intdiv($value, $factor);
            }
        }
        return $value;
    }

    private function factor(): int
    {
        $token = $this->peek();
        ++$this->position;
        if ($token === '(') {
            $value = $this->sum();
            if ($this->peek() !== ')') {
                $this->invalid();
            }
            ++$this->position;
            return $value;
        }
        if ($token === '-' || $token === '+') {
            return $this->integer(($token === '-' ? -1 : 1) * $this->factor());
        }
        if ($token === null || !ctype_digit($token)) {
            $this->invalid();
        }
        return $this->integer($token + 0);
    }
}
