<?php

declare(strict_types=1);

namespace App\Authoring;

use DOMDocument;
use DOMElement;

final class SvgGeometry
{
    private const ELEMENTS = 'svg g path rect circle ellipse line polyline polygon defs linearGradient radialGradient stop title desc';
    private const ATTRIBUTES = 'id viewBox preserveAspectRatio width height x y x1 y1 x2 y2 cx cy r rx ry fx fy d points transform fill fill-opacity fill-rule stroke stroke-width stroke-linecap stroke-linejoin stroke-opacity stroke-dasharray stroke-dashoffset opacity offset stop-color stop-opacity gradientUnits gradientTransform spreadMethod href xlink:href';

    public static function clean(string $source): string
    {
        $doc = new DOMDocument();
        // LIBXML_NO_XXE gibt es erst ab libxml 2.13; ohne DOCTYPE gibt es ohnehin keine externen Entitäten.
        $flags = LIBXML_NONET | (\defined('LIBXML_NO_XXE') ? (int) \constant('LIBXML_NO_XXE') : 0);
        if (str_contains($source, "\0") || stripos($source, '<!DOCTYPE') !== false
            || !@$doc->loadXML($source, $flags)
            || $doc->doctype || $doc->documentElement->nodeName !== 'svg') {
            throw new DraftError('invalid_svg', '/bytes');
        }
        // Nur den geprüften Baum neu aufbauen, ohne Stylesheets, fremde Namensräume oder Verarbeitungsanweisungen.
        $out = new DOMDocument('1.0', 'UTF-8');
        $out->appendChild(self::copy($doc->documentElement, $out));
        return $out->saveXML($out->documentElement);
    }

    private static function copy(DOMElement $element, DOMDocument $out): DOMElement
    {
        $ns = 'http://www.w3.org/2000/svg';
        if (!in_array($element->namespaceURI, [null, $ns], true)
            || !in_array($element->nodeName, explode(' ', self::ELEMENTS), true)) {
            throw new DraftError('unsafe_svg_element', '/bytes');
        }
        $copy = $out->createElementNS($ns, $element->nodeName);
        foreach ($element->attributes as $attr) {
            $key = $attr->nodeName;
            $value = $attr->value;
            if (!in_array($key, explode(' ', self::ATTRIBUTES), true)
                || (str_ends_with($key, 'href') && !preg_match('/^#[\w.-]+$/D', $value))
                || str_contains($value, '\\') || str_contains($value, '/*')
                || (preg_match('/url\s*\(/i', $value) && !preg_match('/^url\(#[\w.-]+\)$/D', $value))) {
                throw new DraftError('unsafe_svg_attribute', '/bytes');
            }
            if ($key === 'xlink:href') {
                $copy->setAttributeNS('http://www.w3.org/1999/xlink', $key, $value);
            } else {
                $copy->setAttribute($key, $value);
            }
        }
        foreach ($element->childNodes as $child) {
            if ($child instanceof DOMElement) {
                $copy->appendChild(self::copy($child, $out));
            } elseif ($child->nodeType === XML_TEXT_NODE) {
                $copy->appendChild($out->createTextNode($child->nodeValue));
            } elseif ($child->nodeType !== XML_COMMENT_NODE) {
                throw new DraftError('unsafe_svg_node', '/bytes');
            }
        }
        return $copy;
    }
}
